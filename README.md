# CourseCrew

CourseCrew is a team assignment and task tracker for an ADBMS MongoDB lab. Teachers create assignments and tasks, and students claim and complete a task. The browser and MongoDB Compass read changes from the same database.

## Run from VS Code on Windows

1. Install Node.js 22.9 or newer, MongoDB Community Server, MongoDB Compass, and VS Code. Git is needed to inspect the branch history.
2. Extract the whole ZIP to a separate folder on D: and open `CourseCrew-Lab` using **File → Open Folder**. Use the new folder as the VS Code workspace root.
3. Open **Run and Debug**, select **CourseCrew**, then press **F5**. The launch installs dependencies on the first run, starts or reuses the local replica set, seeds the sample data, and starts the Express server. It normally opens port 3000 and picks a free port if that port is busy. If the browser does not open automatically, use the CourseCrew URL printed in the Debug Console.
4. In **Demo accounts**, select Teacher, Ayesha or Bilal and enter the demo password. For newly seeded accounts, it is the `DEMO_PASSWORD` in `backend/.env`. If the same MongoDB database already had CourseCrew demo accounts, use their existing password. Seeding preserves existing accounts and tasks.

The VS Code Explorer shows `frontend/`, `backend/` and `database/`. The checked-out Git branch is `main`, which contains the complete app. The `database`, `backend` and `frontend` branches mark the corresponding source checkpoints. Use **Source Control** or `git branch -v` to show the branches, and `git log --oneline --all --decorate` to show their order.

### VS Code terminal or Windows launcher

In the VS Code terminal at the project root:

```powershell
Set-Location backend
npm.cmd run dev
```

The optional `Start-CourseCrew.cmd` in the project root runs the same startup flow. On the first run, npm needs access to its registry to install dependencies. Keep the launcher or terminal open. On subsequent runs, with the local replica set already running, `npm.cmd start` starts only the web server.

A fresh local installation uses MongoDB port 27018 and the data directory `D:\ADBMS\mongo-data` on Windows. The launcher detects common MongoDB installation locations. For a custom install, set `MONGODB_EXECUTABLE` to the full `mongod.exe` path in the launch terminal. Existing `backend/.env` values are kept. For a different MongoDB instance or Atlas, set `MONGODB_URI`, `MONGODB_DB`, and `DEMO_PASSWORD` in that file before running setup. The manual commands are `npm.cmd run mongo:init` for a local replica set, `npm.cmd run seed`, and `npm.cmd start` from `backend/`.

## MongoDB Compass

1. Paste `MONGODB_URI` from `backend/.env` into **Add New Connection** in Compass. The default is `mongodb://127.0.0.1:27018/?directConnection=true&replicaSet=rs0`.
2. Open `assignment_lab` (or the database specified in `backend/.env`), then open `tasks` → **Documents**.
3. Create `Compass Demo Task` in CourseCrew. Filter in Compass with `{ "title": "Compass Demo Task" }` and click **Find**. Edit the task in CourseCrew and click **Refresh** in Compass to see the new value.

## Source structure and demo order

| Feature | Source | What to show |
| --- | --- | --- |
| Validation | `database/schema/validators.js` | **Database Demo → Test validation** rejects a task whose estimate is zero. |
| Indexes | `database/indexes/indexes.js` | Compass → `tasks` → **Indexes** lists a single-field index and a compound index. |
| Query optimization | `database/queries/explain.js` | **Compare index** shows execution statistics before and after indexing a temporary collection. |
| Aggregation | `database/queries/report.js` | **Reports** displays completion counts per student using match, group, sort and lookup stages. |
| Transaction | `backend/controllers/tasks.js`, `backend/controllers/demo.js` | **Test rollback** aborts a claim after the activity insert fails. The task remains open. |
| Concurrency | `backend/controllers/tasks.js` | Two separate student browser sessions try to claim the same open task. One claim wins. |
| Access control | `backend/middleware/auth.js`, `backend/routes/api.js` | Teachers can create and edit. Students can claim an open task and complete their own tasks. |
| Large data | `database/seed/seed.js`, `database/queries/task-list.js` | **Practice Task Archive** shows 10,000 documents, 20 per page. The API projects only the listed task fields. |

`frontend/js/api.js` contains browser fetch calls. `frontend/js/app.js` coordinates the screens, with view rendering and the form editor in neighboring modules. Express serves this frontend and the API from the same port. Keep the local `.env` file private.

## Bonus demo: Ask My Tasks

Sign in as Ayesha or Bilal and click **Ask My Tasks** in the sidebar. Try “Which in-progress tasks are due this week?”, “What have I completed today?”, or “Mere kaun se tasks overdue hain?” For an easy live demo, claim an open task in an active assignment and ask “Show my in-progress tasks.”

Ask My Tasks uses two small Naive Bayes classifiers trained on English and Roman Urdu examples. The classifiers select a task status and due-date range. The backend builds the MongoDB filter, enforces the signed-in student’s identity and team, excludes the practice archive, and reports the matching tasks. The feature runs offline and requires no API key. Weeks run Monday to Sunday, and an overdue task has a date earlier than today and is unfinished. The panel shows the interpreted filters so you can check how it understood the question. The feature uses the existing controller, task query and frontend view modules.
