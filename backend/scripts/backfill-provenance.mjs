import fs from "node:fs";
import pg from "pg";

const DATABASE_URL = process.env.DATABASE_URL;
const DRY_RUN = process.env.DRY_RUN === "1";
const TSV_PATH = process.env.TSV_PATH || "/tmp/sarav_questions.tsv";
const BATCH_SIZE = 100;

if (!DATABASE_URL) throw new Error("DATABASE_URL is required");

function parseLegacyCode(raw) {
  const code = (raw || "").trim();
  if (!code) return null;
  if (code === "ISS1902001") return { code, year: 2019, month: 0 };

  let m = code.match(/^(?:ACET|ISS)(\d{2})(\d{2})\d{4}$/);
  if (m) return { code, year: 2000 + Number(m[1]), month: Number(m[2]) };

  m = code.match(/^(?:ACET|ISS)(\d{2})\d{4}$/);
  if (m) return { code, year: 2000 + Number(m[1]), month: 0 };

  return { code, year: null, month: 0 };
}

const parsedRows = fs
  .readFileSync(TSV_PATH, "utf8")
  .split(/\r?\n/)
  .slice(1)
  .filter(Boolean)
  .map((line) => {
    const [id, qid] = line.split("\t");
    const parsed = parseLegacyCode(qid);
    if (!parsed) return null;
    return {
      questionId: `legacy-q-${Number(id)}`,
      ...parsed,
    };
  })
  .filter(Boolean);

const client = new pg.Client({
  connectionString: DATABASE_URL,
  connectionTimeoutMillis: 15000,
  query_timeout: 30000,
});

console.log(`Connecting to Postgres (${parsedRows.length} TSV rows)...`);
await client.connect();

try {
  await client.query("BEGIN");

  const questionIds = parsedRows.map((r) => r.questionId);

  const qRows = await client.query(
    `SELECT id, "examId" FROM "Question" WHERE id = ANY($1::text[])`,
    [questionIds]
  );
  const questionMap = new Map(qRows.rows.map((r) => [r.id, r]));

  const qeRows = await client.query(
    `SELECT "questionId", "examId" FROM "QuestionExam" WHERE "questionId" = ANY($1::text[])`,
    [questionIds]
  );
  const examsByQuestion = new Map();
  for (const r of qeRows.rows) {
    if (!examsByQuestion.has(r.questionId)) examsByQuestion.set(r.questionId, new Set());
    examsByQuestion.get(r.questionId).add(r.examId);
  }

  const qpRows = await client.query(
    `SELECT qp."questionId", qp."paperId", p."examId"
     FROM "QuestionPaper" qp
     JOIN "Paper" p ON p.id = qp."paperId"
     WHERE qp."questionId" = ANY($1::text[])`,
    [questionIds]
  );
  const paperByQuestionExam = new Map();
  for (const r of qpRows.rows) {
    paperByQuestionExam.set(`${r.questionId}::${r.examId}`, r.paperId);
  }

  let updatedQuestions = 0;
  let insertedProvenance = 0;
  let skippedMissingQuestion = 0;
  let unparsedCodes = 0;

  const provValues = [];

  for (let i = 0; i < parsedRows.length; i += BATCH_SIZE) {
    const chunk = parsedRows.slice(i, i + BATCH_SIZE);

    const updIds = [];
    const updCodes = [];
    const updYears = [];
    const updMonths = [];

    for (const row of chunk) {
      if (row.year == null) unparsedCodes++;
      const q = questionMap.get(row.questionId);
      if (!q) {
        skippedMissingQuestion++;
        continue;
      }

      updatedQuestions++;
      updIds.push(row.questionId);
      updCodes.push(row.code);
      updYears.push(row.year);
      updMonths.push(row.month);

      if (row.year == null) continue;

      const examIds = new Set(examsByQuestion.get(row.questionId) ?? []);
      if (q.examId) examIds.add(q.examId);

      for (const examId of examIds) {
        const paperId = paperByQuestionExam.get(`${row.questionId}::${examId}`) ?? null;
        provValues.push([row.questionId, examId, row.year, row.month, paperId]);
      }
    }

    if (!DRY_RUN && updIds.length > 0) {
      await client.query(
        `UPDATE "Question" AS q
         SET "sourceCode" = v.code,
             "askedYear" = COALESCE(v.year, q."askedYear"),
             "askedMonth" = CASE WHEN v.year IS NOT NULL THEN v.month ELSE q."askedMonth" END
         FROM UNNEST($1::text[], $2::text[], $3::int[], $4::int[])
           AS v(id, code, year, month)
         WHERE q.id = v.id`,
        [updIds, updCodes, updYears, updMonths]
      );
    }

    console.log(`Processed ${Math.min(i + BATCH_SIZE, parsedRows.length)}/${parsedRows.length}`);
  }

  if (provValues.length > 0) {
    if (DRY_RUN) {
      insertedProvenance = provValues.length;
    } else {
      for (let i = 0; i < provValues.length; i += BATCH_SIZE) {
        const chunk = provValues.slice(i, i + BATCH_SIZE);
        const qIds = chunk.map((x) => x[0]);
        const eIds = chunk.map((x) => x[1]);
        const years = chunk.map((x) => x[2]);
        const months = chunk.map((x) => x[3]);
        const pIds = chunk.map((x) => x[4]);

        const res = await client.query(
          `INSERT INTO "ExamYearMonthPaperQuestion"
             ("questionId", "examId", "year", "month", "paperId")
           SELECT * FROM UNNEST($1::text[], $2::text[], $3::int[], $4::int[], $5::text[])
           ON CONFLICT DO NOTHING`,
          [qIds, eIds, years, months, pIds]
        );
        insertedProvenance += res.rowCount;
      }
    }
  }

  if (DRY_RUN) {
    await client.query("ROLLBACK");
  } else {
    await client.query("COMMIT");
  }

  console.log({
    dryRun: DRY_RUN,
    totalTsvRows: parsedRows.length,
    updatedQuestions,
    insertedProvenance,
    skippedMissingQuestion,
    unparsedCodes,
  });
} catch (err) {
  await client.query("ROLLBACK");
  throw err;
} finally {
  await client.end();
}