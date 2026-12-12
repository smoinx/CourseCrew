export async function health(request, response) {
  const { db } = request.app.locals;
  await db.command({ ping: 1 });
  response.json({ status: 'connected', database: db.databaseName, projectDownload: Boolean(process.env.PROJECT_ZIP) });
}
