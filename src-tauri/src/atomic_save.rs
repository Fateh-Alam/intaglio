//! Single-file Save sheet writes. A project or photo is never truncated in place.
use std::{
    fs::{self, File, Metadata},
    io::{self, ErrorKind, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};

pub(super) fn save(path: &Path, bytes: &[u8]) -> io::Result<()> {
    if bytes.is_empty() {
        return Err(io::Error::new(
            ErrorKind::InvalidData,
            "There is nothing to save.",
        ));
    }
    stage_and_save(path, |file| file.write_all(bytes))
}

fn destination(path: &Path) -> io::Result<Option<Metadata>> {
    match fs::symlink_metadata(path) {
        Ok(meta) if !meta.is_file() || meta.permissions().readonly() => Err(io::Error::new(
            ErrorKind::PermissionDenied,
            "Choose a writable file or a new filename.",
        )),
        Ok(meta) => Ok(Some(meta)),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

fn unchanged(before: &Metadata, after: &Metadata) -> bool {
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        if (
            before.dev(),
            before.ino(),
            before.ctime(),
            before.ctime_nsec(),
        ) != (after.dev(), after.ino(), after.ctime(), after.ctime_nsec())
        {
            return false;
        }
    }
    before.len() == after.len() && before.modified().ok() == after.modified().ok()
}

fn stage_and_save(path: &Path, write: impl FnOnce(&mut File) -> io::Result<()>) -> io::Result<()> {
    let mut pending = StagedSave::begin(path)?;
    write(pending.file())?;
    pending.commit()
}

/// Both single-request and chunked saves protect the file that existed when
/// the user picked the destination. Dropping an unfinished save aborts it.
pub(super) struct StagedSave {
    path: PathBuf,
    original: Option<Metadata>,
    staged: tempfile::NamedTempFile,
}

impl StagedSave {
    pub(super) fn begin(path: &Path) -> io::Result<Self> {
        let folder = path.parent().ok_or(ErrorKind::InvalidInput)?;
        let original = destination(path)?;
        // Staging next to the destination keeps the final rename on one volume.
        // Dropping the temporary file cleans up a failed write or failed rename.
        let staged = tempfile::Builder::new()
            .prefix(".silvergrain-save-")
            .tempfile_in(folder)?;
        Ok(Self {
            path: path.to_owned(),
            original,
            staged,
        })
    }

    pub(super) fn file(&mut self) -> &mut File {
        self.staged.as_file_mut()
    }

    pub(super) fn commit(self) -> io::Result<()> {
        let Self {
            path,
            original,
            mut staged,
        } = self;
        let path = path.as_path();
        staged.as_file_mut().flush()?;
        #[cfg(unix)]
        if let Some(meta) = &original {
            use std::os::unix::fs::PermissionsExt;
            staged
                .as_file()
                .set_permissions(fs::Permissions::from_mode(
                    meta.permissions().mode() & 0o777,
                ))?;
        }
        staged.as_file().sync_all()?;

        // Serialize only the commit, so two overlapping Save sheets cannot both
        // replace the same version. Never clobber a new file that arrived mid-save.
        static COMMIT: Mutex<()> = Mutex::new(());
        let _lock = COMMIT
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if let Some(before) = original {
            if !destination(path)?.is_some_and(|after| unchanged(&before, &after)) {
                return Err(io::Error::new(
                    ErrorKind::AlreadyExists,
                    "The destination changed during saving. Check it and save again.",
                ));
            }
            staged.persist(path).map_err(|error| error.error)?;
        } else {
            staged
                .persist_noclobber(path)
                .map_err(|error| error.error)?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn publishes_complete_projects_and_photo_copies_only() {
        let folder = tempfile::tempdir().unwrap();
        for name in ["A project.etch", "Café.png"] {
            let path = folder.path().join(name);
            save(&path, b"original").unwrap();
            stage_and_save(&path, |file| {
                file.write_all(b"new ")?;
                assert_eq!(fs::read(&path)?, b"original");
                file.write_all(b"version")
            })
            .unwrap();
            assert_eq!(fs::read(path).unwrap(), b"new version");
        }
        assert_eq!(fs::read_dir(folder.path()).unwrap().count(), 2);
    }

    #[test]
    fn interrupted_and_empty_writes_keep_the_original_and_remove_temporary_files() {
        let folder = tempfile::tempdir().unwrap();
        let name = folder.path().join("project.etch");
        fs::write(&name, b"original").unwrap();
        for target in [&name, &folder.path().join("photo.png")] {
            let result = stage_and_save(target, |file| {
                file.write_all(b"incomplete")?;
                Err(io::Error::from(ErrorKind::Interrupted))
            });
            assert_eq!(result.unwrap_err().kind(), ErrorKind::Interrupted);
            assert!(save(target, &[]).is_err());
        }
        assert_eq!(fs::read(&name).unwrap(), b"original");
        assert_eq!(fs::read_dir(folder.path()).unwrap().count(), 1);
    }

    #[test]
    fn refuses_a_concurrent_save_even_if_the_file_was_initially_missing() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("copy.png");
        for winner in [b"first".as_slice(), b"later"] {
            let result = stage_and_save(&path, |file| {
                file.write_all(b"stale")?;
                save(&path, winner)
            });
            assert_eq!(result.unwrap_err().kind(), ErrorKind::AlreadyExists);
            assert_eq!(fs::read(&path).unwrap(), winner);
        }
        assert_eq!(fs::read_dir(folder.path()).unwrap().count(), 1);
    }

    #[test]
    fn abrupt_exit_during_staging_protects_the_original() {
        const FLAG: &str = "SILVERGRAIN_ATOMIC_SAVE_EXIT_TEST";
        if std::env::var_os(FLAG).is_some() {
            // Exit without stack unwinding or the temporary file destructor.
            let path = Path::new("project.etch");
            assert_eq!(fs::read(path).unwrap(), b"original");
            let _ = stage_and_save(path, |file| {
                file.write_all(b"incomplete")?;
                file.sync_all()?;
                std::process::exit(73)
            });
            panic!("Child did not reach the interrupted write");
        }

        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("project.etch");
        fs::write(&path, b"original").unwrap();
        let child = std::process::Command::new(std::env::current_exe().unwrap())
            .arg("--exact")
            .arg("atomic_save::tests::abrupt_exit_during_staging_protects_the_original")
            .env(FLAG, "1")
            .current_dir(folder.path())
            .output()
            .unwrap();
        assert_eq!(
            child.status.code(),
            Some(73),
            "{}",
            String::from_utf8_lossy(&child.stderr)
        );
        assert_eq!(fs::read(&path).unwrap(), b"original");
        // A later Save must work even if a crash left a hidden staging file.
        save(&path, b"recovered").unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"recovered");
    }

    #[cfg(unix)]
    #[test]
    fn avoids_symlinks_and_preserves_regular_file_permissions() {
        use std::os::unix::fs::{symlink, PermissionsExt};
        let folder = tempfile::tempdir().unwrap();
        let original = folder.path().join("original.etch");
        let link = folder.path().join("link.etch");
        fs::write(&original, b"original").unwrap();
        symlink(&original, &link).unwrap();
        assert!(save(&link, b"unsafe").is_err());
        assert_eq!(fs::read(&original).unwrap(), b"original");
        fs::set_permissions(&original, fs::Permissions::from_mode(0o640)).unwrap();
        save(&original, b"new").unwrap();
        assert_eq!(
            original.metadata().unwrap().permissions().mode() & 0o777,
            0o640
        );
        fs::set_permissions(&original, fs::Permissions::from_mode(0o440)).unwrap();
        assert!(save(&original, b"unsafe").is_err());
        assert_eq!(fs::read(&original).unwrap(), b"new");
    }
}
