# Frequency separation at 24 MP

The combined preview's Photo tools worker completed a full-size edit after an interrupted edit on an 8 GB Apple M3 on 13 December 2026. The final check used Node 24.1.0. Both jobs ran in the same process, with one worker active at a time.

## Run locally

From the project root on an idle Mac with dependencies installed, run `node scripts/check-photo-worker.mjs`. The script uses esbuild in memory and leaves public assets unchanged. It checks the Mac memory pressure monitor before each job and stops below a reported 30% free. It also stops if process resident memory is already 460 MiB or higher or the host retains a large transfer buffer before retrying.

The test bundles `app/lib/photoTools.worker.ts` with the editor defaults. A small Node worker adapter supplies the browser message interface. The worker calls `processPhoto` from `app/lib/photoJob.ts`. Each run transfers one deterministic 6000 × 4000 RGBA8 gradient and texture pattern. The input buffer detaches from the caller. The frequency separation settings used radius 0.009, texture 1.1, colour 1 and light 0.

## Local measurements

| Observation | Final script |
| --- | ---: |
| Initial process resident memory | 78.1 MiB |
| Process resident memory after creating the first input | 170.1 MiB |
| Cancellation requested after the first worker started | 150.8 ms |
| Time from termination request to worker exit | 1.8 ms |
| Process resident memory one second after exit | 406.7 MiB |
| Process resident memory before retry | 317.9 MiB |
| Retry processing inside the worker | 7,397.7 ms |
| Retry from worker creation to returned pixels | 7,430.8 ms |
| Peak resident memory for the whole process | 545.3 MiB |

The first worker exited without returning pixels. The replacement worker returned 96,000,000 bytes, preserved every alpha value and changed the image. The SHA-256 of the output was `b9b39f37e520f5848e5e35ee93f3e2be3c50d7cd753b62786d89c4ae243d194d`. An earlier diagnostic run that requested garbage collection between jobs produced the same digest. It measured 4,290.9 ms inside the worker, 4,339.6 ms round trip and 538.4 MiB peak process resident memory. The timing varied considerably between the two runs.

## Interpreting the result

The cancellation check waits for both 150 ms and evidence of additional working memory before requesting termination. A quick exit does not imply an immediate drop in resident memory. Early attempts stopped at conservative preflight limits when the allocator retained pages. The final script waits up to five seconds after exit, verifies the host's remaining ArrayBuffer footprint is below 8 MiB and checks pressure before allocating the next frame.

The maximum comes from Node's process resource usage. Phase samples use a 10 ms interval and include the host, worker and runtime. Retry growth alone understates the memory needed because freed pages can be reused. Input generation, hashing and the wait between jobs are outside the processing timer.

This measures the JavaScript worker on one synthetic 8-bit still. It excludes browser and native UI scheduling, file decoding, canvas staging, PNG encoding, disk writes and Metal rendering. It does not qualify interactive frame latency, 16-bit jobs, multiple photographs, low-memory devices or cancellation through the editor's button.
