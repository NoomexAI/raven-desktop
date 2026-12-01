Raven is a workspace for investigating documents. The Library holds your documents, workspace tabs hold your tools and conversation timelines, and the Agent panel follows the active conversation.

## Configure models

1. Check the bottom status bar for **Backend connected**.
2. Open **Settings → Models**. You can also type `Models` in the title-bar command palette and press Enter to open the same controls in Quick Access.
3. Choose a model under **Language model** and **Embedding model**. For Ollama, choose from the models installed on your machine. For LiteLLM, choose a provider and a compatible model, then supply the credentials that provider requires.
4. Choose **Apply model pair**. Wait for **Models ready** in the main window’s status bar. If applying fails, open **Status History** to see where the operation stopped.

![The Models settings page with an active Ollama language model and embedding model](./screenshots/models.png)

## Investigate your first document

1. [Create a knowledge](./library.md#create-a-knowledge) to hold your document.
2. [Start an ingestion queue](./ingestion.md#start-the-queue) and wait until the file is marked **Completed**.
3. [Open the document in Navigate](./investigate.md#browse-a-document) to check its stored sections.
4. When you have a question, [create a scoped conversation](./conversations.md#create-a-conversation) or [run Retrieve](./investigate.md#retrieve-evidence) directly from Tools.
