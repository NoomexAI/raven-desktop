Ingestion parses your documents, creates searchable sections, and indexes them with your embedding model. [Configure models](./get-started.md#configure-models) before starting.

## Choose a knowledge and files

1. Open **File → Ingest** to choose a knowledge yourself, or click **Ingest** on a Library card to open Quick Access with that knowledge already selected.
2. In **Ingestion**, type in the knowledge field to filter the list and pick a destination.
3. Click the folder button beside **File paths** and select one or more files.

## Start the queue

1. Choose **Ingest** to add your selected files and start immediately. To prepare a batch first, choose **Add to queue**, repeat for any other files or knowledges, then choose **Start queue**.
2. Watch the active file’s progress and expand **Status history** on its progress card for individual events. Failed files show an error and the queue continues to the next file.
3. Once a file is **Completed**, open its knowledge’s [Files list](./library.md#manage-files-and-knowledges) or [browse it in Navigate](./investigate.md#browse-a-document).

![Quick Access showing a running ingestion, a pending file, a completed file, and the queue controls](./screenshots/ingestion.png)

## Pause, resume, or cancel

- **Pause queue** stops the active ingestion and leaves it pending for **Resume queue**. It starts that file again when resumed.
- **Cancel queue** cancels the active file and pending files. Completed files stay in the Library.
- **Clear history** clears finished queue entries. The files themselves are managed in the Library.

You can close Quick Access and keep working while the queue runs. Open **View → Status History** to see ingestion events from the main window.
