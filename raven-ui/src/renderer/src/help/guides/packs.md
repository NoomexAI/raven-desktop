Profiles give each workspace its own library and conversations. Packs move selected Raven data between profiles or installations.

## Manage profiles

1. Open **Profiles** in the navigation rail, or click the active profile in the status bar.
2. To create a profile, enter a name and choose whether to copy runtime settings. Select the profile in the list to inspect it, then choose **Switch profile** to activate it.
3. Finish or cancel running work before switching profiles.

## Create a pack

1. Choose **File → Pack** to open the Pack workspace tab.
2. Select whole groups or individual knowledges and conversations under **Data**. Timeline layout data is included for the selected conversations.
3. Optionally choose custom themes or add JSON files such as [exported evidence](./investigate.md#retrieve-evidence).
4. Choose **Create pack** and select where to save it.

![The Pack workspace tab with Library data, a conversation, and an attached evidence JSON selected](./screenshots/pack.png)

Packing data briefly restarts the backend. If the status bar asks you to configure models afterward, [apply your model pair](./get-started.md#configure-models) again.

## Import a pack

1. In the Pack tab, choose **Import a pack…** and open the archive.
2. Review what will be imported. Choose a destination profile or create a new one.
3. If Raven reports a conflict, pick another profile or review the replacement options before continuing. Importing a selected conversation alongside its referenced knowledges keeps its sources available in the destination profile.
