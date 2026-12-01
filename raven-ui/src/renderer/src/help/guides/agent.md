The Agent panel follows the active conversation tab. The agent can use the conversation’s document scope and recent manual activities when answering.

## Ask a question

1. Open a conversation and check the status bar for **Models ready**. If the panel is hidden, choose **View → Agent Panel**.
2. Enter a question in the message box. Press **Enter** to send or **Shift+Enter** to insert a line break.
3. When available, expand **Thinking** to see the model’s intermediate text. The stop button cancels the turn. To retry a cancelled question, send the prompt again.

## Inspect the chain of actions

1. Click the chain icon below a saved agent response to open its turn in the **Viewer**. You can also expand the result beneath the corresponding **Agent message** in the timeline.
2. Read the prompt and response, and expand **Thinking** and **Tools** to inspect the recorded steps.
3. When a recorded result references a file, use its reconstruction action to inspect the stored source. Sections used by the agent are highlighted when the recorded tool output identifies them.

![The Agent panel beside a Viewer tab showing the prompt and response from a saved turn](./screenshots/agent.png)

Use the copy icon below a response to copy it in full, or the copy icon on a code block to copy that block.
