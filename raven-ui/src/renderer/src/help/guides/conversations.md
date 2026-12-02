A conversation has a document scope, a timeline for manual activities, and an Agent panel for questions. Open multiple conversations in workspace tabs to move between investigations.

## Create a conversation

1. Choose **File → New Conversation** or click **+** in the **Conversations** header.
2. Enter a name if you have one. Otherwise, the agent can name the conversation after its first turn.
3. [Choose the conversation scope](#choose-the-conversation-scope) and review the **Scope** summary at the bottom of the dialog.
4. Create the conversation, then click its card in the list to open its timeline.

## Choose the conversation scope

Raven saves the scope when you create the conversation and resolves it against the Library each time it retrieves documents.

| Selection                  | What retrieval can use                                                            | What **Scope** shows                         |
| -------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------- |
| **All**                    | The entire Library, including newly added knowledges and files.                   | `All`                                        |
| A knowledge checkbox       | Every file in that knowledge, including files you ingest later.                   | One line with the knowledge name.            |
| Individual file checkboxes | Only the files you checked, even if you checked every file available at the time. | One `knowledge/file` line per selected file. |

To select a whole knowledge, clear **All** and check the box beside the knowledge name. Its file checkboxes appear checked and disabled because the knowledge selection already covers them. To select files individually, leave the knowledge checkbox clear, expand **Files**, and check each file you want. You can combine whole knowledges and individual files from other knowledges. **Search scope** filters the list so you can find sources by knowledge or file name.

For example, suppose **Coastal fieldwork** contains `Sampling plan.pdf` and `Trip log.txt`. If you check **Coastal fieldwork**, a later ingestion of `Calibration log.txt` puts it in scope. If you check the two files individually, retrieval stays limited to those two files. The **Scope** summary lets you confirm which choice you made before creating the conversation.

Removing a file from a whole-knowledge selection leaves the remaining files in scope. Removing an individually selected file or an explicitly selected knowledge makes the conversation [read-only](#read-only-conversations). **Navigate** still browses the full Library independently of the conversation’s scope.

## Run a manual activity

1. Click the input line at the end of the timeline and start typing a tool name such as `List files`.
2. Choose the matching command and press Enter to insert a card. Fill in any inputs and click the play button on the card. Run pending cards in the order you added them.
3. Expand an item beneath the card to inspect its result. **Open in tab** opens it in the Viewer. Start a line with the `Comment` command to label a group of activities, and use a blank line to end the group.
4. Use the header’s search, activity filter, and view controls to find entries and change how much detail is visible.

![A conversation timeline with a List files activity, its expanded result, and the timeline view controls](./screenshots/timeline.png)

**Recorded** means Raven has saved the activity for the conversation. The next successful agent turn can incorporate recent activities and link the ones it uses to that turn. Linked activities show **Committed**.

## Add a timeline comment

Double-click any timeline circle in a block to edit its comment inline. If the block has no comment, Raven opens the editor above its first entry. The timeline scrolls to the editor. Press **Enter** to save or **Escape** to cancel.

## Read-only conversations

A conversation with missing sources stays available for reviewing its history. The read-only notice in the workspace identifies what’s missing. To continue investigating with the remaining files, create a conversation scoped to the sources still in the Library.

Next, [ask the agent about your documents](./agent.md#ask-a-question).
