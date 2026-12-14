// 引擎冒烟测试：用参考 SQL 跑全部练习，必须 100% 通过；
// 再用故意写错的答案，必须 100% 判不通过。
// 运行: tsc -p tsconfig.main.json && node scripts/smoke.mjs
import { runExercise } from '../dist/main/sandbox.js';
import { EXERCISES, EX_MAP } from '../dist/shared/exercises.js';

const run = async () => {
  let passCount = 0;
  let failCount = 0;

  for (const ex of EXERCISES) {
    const report = await runExercise(ex, ex.solution);
    const passed = report.passed;
    if (passed) passCount++;
    else failCount++;
    console.log(
      `${passed ? '✅' : '❌'} ${ex.id}  (checks=${report.results.filter((r) => r.ok).length}/${report.results.length}${report.userSqlError ? ', ERR: ' + report.userSqlError.split('\n')[0] : ''})`
    );
    if (!passed) {
      for (const r of report.results) {
        if (!r.ok) console.log('     ✗', r.description, r.detail ? '— ' + r.detail : '');
      }
    }
  }

  // 故意写错的必须不过
  const wrongCases = [
    { ex: EX_MAP['ex-where'], sql: "SELECT name, salary FROM employees WHERE dept = '市场' ORDER BY salary DESC;" },
    { ex: EX_MAP['ex-first-select'], sql: 'SELECT * FROM employees WHERE id < 3;' },
    { ex: EX_MAP['ex-aggregate'], sql: "SELECT dept, AVG(salary) AS avg_salary FROM employees GROUP BY dept ORDER BY avg_salary DESC;" }
  ];
  let wrongRejected = 0;
  for (const c of wrongCases) {
    const r = await runExercise(c.ex, c.sql);
    const rejected = !r.passed;
    if (rejected) wrongRejected++;
    console.log(`${rejected ? '✅' : '❌'} 错答被拒: ${c.ex.id}`);
  }

  console.log(`\n=== 参考答案: ${passCount}/${EXERCISES.length} 通过 | 错答拒绝: ${wrongRejected}/${wrongCases.length} ===`);
  if (failCount > 0 || wrongRejected < wrongCases.length) process.exit(1);
};

run().catch((e) => {
  console.error('SMOKE FAIL:', e);
  process.exit(1);
});
