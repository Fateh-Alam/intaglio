//! One owner for the entire check, approval and install. Only that owner
//! publishes events, always after releasing the lock used by IPC and AppKit.
use std::{
    future::{poll_fn, Future},
    pin::pin,
    sync::{Mutex, MutexGuard},
    task::{Poll, Waker},
    time::{Duration, Instant},
};

use serde::Serialize;
use tauri_plugin_updater::Update;

const PUBLISH_INTERVAL: Duration = Duration::from_millis(100);

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
enum Phase {
    #[default]
    Idle,
    Downloading,
    Verifying,
    Installing,
    Restarting,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
pub struct Progress {
    phase: Phase,
    version: String,
    received: u64,
    total: Option<u64>,
}

#[derive(Default)]
struct Inner {
    progress: Progress,
    busy: bool,
    asked: bool,
    cancelled: bool,
    waiter: Option<Waker>,
    last_event: Option<Instant>,
}

#[derive(Default)]
pub struct Tracker(Mutex<Inner>);

pub(super) struct Flight<'a> {
    tracker: &'a Tracker,
    publish: Box<dyn Fn(Progress) + Send + Sync + 'a>,
}

impl Tracker {
    fn lock(&self) -> MutexGuard<'_, Inner> {
        self.0.lock().unwrap_or_else(|error| error.into_inner())
    }

    pub(super) fn begin<'a>(
        &'a self,
        asked: bool,
        publish: impl Fn(Progress) + Send + Sync + 'a,
    ) -> Option<Flight<'a>> {
        let mut state = self.lock();
        // A manual request can join the scheduled check and get its result.
        state.asked |= asked;
        if state.busy {
            return None;
        }
        state.busy = true;
        Some(Flight {
            tracker: self,
            publish: Box::new(publish),
        })
    }

    pub(super) fn snapshot(&self) -> Progress {
        self.lock().progress.clone()
    }

    pub fn replacing_app(&self) -> bool {
        matches!(
            self.lock().progress.phase,
            Phase::Installing | Phase::Restarting
        )
    }

    pub(super) fn cancel(&self) -> Result<(), String> {
        let waiter = {
            let mut state = self.lock();
            if state.progress.phase != Phase::Downloading || state.cancelled {
                return Err("Only an active download can be cancelled.".into());
            }
            state.cancelled = true;
            state.waiter.take()
        };
        // Wake even if the server is stalled, without holding the mutex.
        if let Some(waiter) = waiter {
            waiter.wake();
        }
        Ok(())
    }
}

impl Flight<'_> {
    pub(super) fn asked(&self) -> bool {
        self.tracker.lock().asked
    }

    fn start(&self, version: &str, now: Instant) {
        let snapshot = {
            let mut state = self.tracker.lock();
            state.progress = Progress {
                phase: Phase::Downloading,
                version: version.into(),
                ..Progress::default()
            };
            state.last_event = Some(now);
            state.progress.clone()
        };
        (self.publish)(snapshot);
    }

    fn chunk(&self, size: usize, total: Option<u64>, now: Instant) {
        let snapshot = {
            let mut state = self.tracker.lock();
            if state.cancelled || state.progress.phase != Phase::Downloading || size == 0 {
                return;
            }
            let p = &mut state.progress;
            p.received = p.received.saturating_add(size as u64);
            p.total = total.filter(|&length| length >= p.received);
            // Polling the snapshot always gets the latest byte count.
            if state
                .last_event
                .is_some_and(|last| now.duration_since(last) < PUBLISH_INTERVAL)
            {
                return;
            }
            state.last_event = Some(now);
            state.progress.clone()
        };
        (self.publish)(snapshot);
    }

    fn advance(&self, from: Phase, to: Phase) -> bool {
        let snapshot = {
            let mut state = self.tracker.lock();
            if state.cancelled || state.progress.phase != from {
                return false;
            }
            state.waiter = None;
            state.progress.phase = to;
            state.progress.clone()
        };
        (self.publish)(snapshot);
        true
    }

    async fn cancellable<T>(&self, future: impl Future<Output = T>) -> Option<T> {
        let mut future = pin!(future);
        poll_fn(|cx| {
            {
                let mut state = self.tracker.lock();
                if state.cancelled {
                    return Poll::Ready(None);
                }
                state.waiter = Some(cx.waker().clone());
            }
            // Tauri invokes both callbacks inside poll, so never hold the
            // state lock here. Cancellation wins even on the last chunk.
            let result = future.as_mut().poll(cx);
            if self.tracker.lock().cancelled {
                Poll::Ready(None)
            } else {
                result.map(Some)
            }
        })
        .await
    }

    pub(super) async fn download(
        &self,
        update: &Update,
    ) -> Option<tauri_plugin_updater::Result<Vec<u8>>> {
        self.start(&update.version, Instant::now());
        // The finish callback runs just before Tauri verifies the signature.
        // Only Ok(bytes) from download is proof of successful verification.
        let result = self
            .cancellable(update.download(
                |size, total| self.chunk(size, total, Instant::now()),
                || {
                    self.advance(Phase::Downloading, Phase::Verifying);
                },
            ))
            .await;
        if !matches!(&result, Some(Ok(_))) {
            self.clear();
        }
        result
    }

    pub(super) fn installing(&self) -> bool {
        self.advance(Phase::Verifying, Phase::Installing)
    }

    pub(super) fn restarting(&self) {
        self.advance(Phase::Installing, Phase::Restarting);
    }

    pub(super) fn clear(&self) {
        {
            let mut state = self.tracker.lock();
            if state.progress.phase == Phase::Idle {
                return;
            }
            state.waiter = None;
            state.progress = Progress::default();
        }
        (self.publish)(Progress::default());
    }
}

impl Drop for Flight<'_> {
    fn drop(&mut self) {
        // Publish the reset before another owner can start a new transfer.
        self.clear();
        *self.tracker.lock() = Inner::default();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        future::pending,
        sync::{
            atomic::{AtomicBool, Ordering},
            Arc,
        },
        task::{Context, Wake},
    };

    #[test]
    fn progress_is_throttled_but_never_loses_bytes_or_phase_changes() {
        let tracker = Tracker::default();
        let events = Mutex::new(Vec::new());
        let start = Instant::now();
        {
            let flight = tracker
                .begin(false, |event| {
                    assert_eq!(tracker.snapshot(), event);
                    events.lock().unwrap().push(event);
                })
                .unwrap();
            assert!(tracker.begin(true, |_| unreachable!()).is_none());
            assert!(flight.asked());
            flight.start("2.0.0", start);
            let total = Some(100);
            flight.chunk(15, total, start + Duration::from_millis(20));
            flight.chunk(45, total, start + Duration::from_millis(60));
            assert_eq!(events.lock().unwrap().len(), 1);
            assert_eq!(tracker.snapshot().received, 60);
            flight.chunk(30, total, start + PUBLISH_INTERVAL);
            flight.chunk(10, total, start + PUBLISH_INTERVAL);
            assert!(!flight.installing());
            assert!(flight.advance(Phase::Downloading, Phase::Verifying));
            assert!(tracker.cancel().is_err());
            assert!(!tracker.replacing_app());
            assert!(flight.installing());
            assert!(tracker.replacing_app());
            flight.restarting();
            assert!(tracker.replacing_app());
        }
        let events = events.lock().unwrap();
        use Phase::*;
        assert_eq!(
            events
                .iter()
                .map(|p| (p.phase, p.received))
                .collect::<Vec<_>>(),
            [
                (Downloading, 0),
                (Downloading, 90),
                (Verifying, 100),
                (Installing, 100),
                (Restarting, 100),
                (Idle, 0)
            ]
        );
        assert_eq!(events[2].total, Some(100));
        assert!(!tracker.replacing_app());
    }

    #[test]
    fn missing_length_serializes_as_null_and_failures_return_to_idle_once() {
        let tracker = Tracker::default();
        let events = Mutex::new(Vec::new());
        let start = Instant::now();
        {
            let flight = tracker
                .begin(true, |p| events.lock().unwrap().push(p))
                .unwrap();
            flight.start("1.0.0-rc.10", start);
            flight.chunk(1024, None, start + PUBLISH_INTERVAL);
            assert_eq!(
                serde_json::to_value(tracker.snapshot()).unwrap(),
                serde_json::json!({
                    "phase":"downloading", "version":"1.0.0-rc.10", "received":1024, "total":null
                })
            );
            flight.clear();
            flight.chunk(2048, None, start + PUBLISH_INTERVAL * 2);
            assert_eq!(tracker.snapshot(), Progress::default());
            assert!(tracker.begin(true, |_| unreachable!()).is_none());
        }
        assert_eq!(events.lock().unwrap().len(), 3);
        assert!(tracker.begin(false, |_| {}).is_some());
    }

    #[test]
    fn cancellation_interrupts_a_stalled_transfer_and_blocks_late_finish() {
        let tracker = Tracker::default();
        assert!(tracker.cancel().is_err());
        {
            let flight = tracker.begin(true, |_| {}).unwrap();
            flight.start("2.0.0", Instant::now());
            #[derive(Default)]
            struct Signal(AtomicBool);
            impl Wake for Signal {
                fn wake(self: Arc<Self>) {
                    self.0.store(true, Ordering::SeqCst);
                }
            }
            let signal = Arc::new(Signal::default());
            let waker = Waker::from(signal.clone());
            let mut cx = Context::from_waker(&waker);
            let mut download = pin!(flight.cancellable(pending::<()>()));
            assert!(download.as_mut().poll(&mut cx).is_pending());
            tracker.cancel().unwrap();
            assert!(signal.0.load(Ordering::SeqCst));
            assert_eq!(download.as_mut().poll(&mut cx), Poll::Ready(None));
            assert!(!flight.advance(Phase::Downloading, Phase::Verifying));
            assert!(!flight.installing());
            assert!(tracker.cancel().is_err());
        }
        assert_eq!(tracker.snapshot(), Progress::default());
    }

    #[test]
    fn cancellation_on_the_final_chunk_cannot_install_even_if_bytes_are_ready() {
        let tracker = Tracker::default();
        let flight = tracker.begin(false, |_| {}).unwrap();
        flight.start("2.0.0", Instant::now());
        let outcome = tauri::async_runtime::block_on(flight.cancellable(async {
            flight.chunk(16, Some(16), Instant::now());
            tracker.cancel().unwrap();
            flight.advance(Phase::Downloading, Phase::Verifying);
            vec![0u8; 16]
        }));
        assert_eq!(outcome, None);
        assert!(!flight.installing());
    }
}
