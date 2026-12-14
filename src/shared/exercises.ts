// 课程 + 练习数据（内容主体）。
// 练习判题由主进程执行：seed 建数据 -> 学员 SQL -> checks 断言。
//
// checks DSL（主进程 parseCheck）：
//   outEquals("期望值矩阵")   重新执行学员那条 SELECT，逐格比对；行用 | 分、列用 , 分
//   rows("sql", 期望值)       对数据库当前状态跑一条独立查询，取第一格比对
//   created("table", 名)      建表类断言
//   column("table", 表, 列)  列结构断言
//   match("正则")            文本结构判定（PL/SQL 等不能执行的语法用它，配合 noExecute）

import type { Dialect, Exercise } from './types';

// 各练习的公共 seed（练习沙箱彼此隔离，seed 自包含）
const SHOP_SEED = `
CREATE TABLE employees (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  dept TEXT NOT NULL,
  salary REAL NOT NULL
);
INSERT INTO employees VALUES (1, '张伟', '销售', 8500);
INSERT INTO employees VALUES (2, '李娜', '销售', 9200);
INSERT INTO employees VALUES (3, '王强', '技术', 15000);
INSERT INTO employees VALUES (4, '赵敏', '技术', 17500);
INSERT INTO employees VALUES (5, '陈晨', '市场', 12000);
`;

const ORDERS_FULL = `
CREATE TABLE customers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  created_at TEXT NOT NULL
);
INSERT INTO customers VALUES (1, '北京华信科技', '北京', '2025-03-12');
INSERT INTO customers VALUES (2, '上海云启网络', '上海', '2025-07-01');
INSERT INTO customers VALUES (3, '广州星联电子', '广州', '2025-11-20');
INSERT INTO customers VALUES (4, '深圳远航物流', '深圳', '2026-01-05');

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL,
  amount REAL NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('paid','pending','cancelled')),
  ordered_at TEXT NOT NULL
);
INSERT INTO orders VALUES (101, 1, 29999.0, 'paid', '2026-03-02');
INSERT INTO orders VALUES (102, 2, 15800.0, 'paid', '2026-04-18');
INSERT INTO orders VALUES (103, 1, 899.0, 'pending', '2026-05-06');
INSERT INTO orders VALUES (104, 3, 6400.0, 'cancelled', '2026-05-30');
INSERT INTO orders VALUES (105, 4, 43200.0, 'paid', '2026-06-11');
INSERT INTO orders VALUES (106, 2, 760.0, 'paid', '2026-08-09');
INSERT INTO orders VALUES (107, 3, 12800.0, 'pending', '2026-09-22');
INSERT INTO orders VALUES (108, 4, 3500.0, 'paid', '2026-11-03');
`;

// 带可空 discount 列的订单（NVL 题专用）
const ORDERS_NULL = `
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL,
  amount REAL NOT NULL,
  discount REAL,
  status TEXT NOT NULL CHECK (status IN ('paid','pending','cancelled')),
  ordered_at TEXT NOT NULL
);
INSERT INTO orders VALUES (101, 1, 29999.0, NULL, 'paid', '2026-03-02');
INSERT INTO orders VALUES (102, 2, 15800.0, 200.0, 'paid', '2026-04-18');
INSERT INTO orders VALUES (103, 1, 899.0, NULL, 'pending', '2026-05-06');
INSERT INTO orders VALUES (104, 3, 6400.0, 100.0, 'cancelled', '2026-05-30');
INSERT INTO orders VALUES (105, 4, 43200.0, NULL, 'paid', '2026-06-11');
INSERT INTO orders VALUES (106, 2, 760.0, 50.0, 'paid', '2026-08-09');
INSERT INTO orders VALUES (107, 3, 12800.0, NULL, 'pending', '2026-09-22');
INSERT INTO orders VALUES (108, 4, 3500.0, 100.0, 'paid', '2026-11-03');
`;

export const EXERCISES: Exercise[] = [
  // ========== 第 1 课：SELECT ==========
  {
    id: 'ex-first-select',
    dialect: 'tsql',
    title: '第一次 SELECT：把所有员工查出来',
    brief:
      '**SELECT 是数据库的第一句话。**\n\n' +
      '数据按"表"存放，表由"列"（字段）和"行"（记录）组成。取数据用：\n\n' +
      '    SELECT 列名 FROM 表名;\n\n' +
      '- 列与列之间用逗号 `,` 分隔\n' +
      '- `*` 表示所有列\n' +
      '- 多条语句时以分号 `;` 结尾',
    task: '查询 employees 表的全部列、全部行（5 个员工都要出来）。',
    seedSql: SHOP_SEED,
    checks: [
      'outEquals("1,张伟,销售,8500|2,李娜,销售,9200|3,王强,技术,15000|4,赵敏,技术,17500|5,陈晨,市场,12000")'
    ],
    starterSql: '-- 提示：SELECT ... FROM employees\n',
    level: 1,
    solution: 'SELECT * FROM employees;'
  },
  {
    id: 'ex-where',
    dialect: 'tsql',
    title: 'WHERE：只取我想要的行',
    brief:
      'WHERE 取数时加条件，只保留满足条件的行。\n\n' +
      '常用比较：`=` 等于、`<>` 不等、`>` 大于、`>=`、`<`、`<=`。\n' +
      '文本条件要用单引号：`dept = \'技术\'`。\n' +
      '`ORDER BY 列 DESC` 让结果从高到低排。',
    task: '查询 employees 中 dept 为"技术"的员工，只要 name、salary 两列，按 salary 从高到低排序。',
    seedSql: SHOP_SEED,
    checks: ['outEquals("赵敏,17500|王强,15000")'],
    starterSql: 'SELECT ... FROM employees WHERE ... ORDER BY ...;\n',
    level: 1,
    solution: "SELECT name, salary FROM employees WHERE dept = '技术' ORDER BY salary DESC;"
  },
  {
    id: 'ex-between-in',
    dialect: 'tsql',
    title: 'BETWEEN 与 OR：组合条件',
    brief:
      '- `BETWEEN a AND b`：取值在 a~b 之间（**含两端**）\n' +
      '- `OR` / `AND`：组合多个条件\n' +
      '- `IN (v1, v2, ...)`：取值在列表任意一个\n' +
      '- `LIKE \'%京\'`：模糊匹配，`%` 代表任意字符串',
    task:
      '查询 employees 中 salary 在 8000 到 15000 之间、或 dept 是"市场"的员工。' +
      '输出 name, dept, salary，按 salary 升序。',
    seedSql: SHOP_SEED,
    checks: ['outEquals("张伟,销售,8500|李娜,销售,9200|陈晨,市场,12000|王强,技术,15000")'],
    starterSql: 'SELECT ... FROM employees WHERE ... ;\n',
    level: 2,
    solution:
      "SELECT name, dept, salary FROM employees " +
      "WHERE salary BETWEEN 8000 AND 15000 OR dept = '市场' ORDER BY salary;"
  },
  {
    id: 'ex-aggregate',
    dialect: 'tsql',
    title: '聚合 + GROUP BY / HAVING',
    brief:
      '聚合函数对一组值算出一个值：\n' +
      '- `COUNT(*)` 行数\n- `SUM(x)` 求和\n- `AVG(x)` 平均\n- `MAX(x)` / `MIN(x)`\n\n' +
      '`GROUP BY` 先按某列分组再聚合；\n' +
      '对"聚合结果"再过滤，用 `HAVING`（WHERE 不能过滤聚合值，这是新手常错点）。',
    task: '统计每个部门的平均薪资，只要平均薪资 >= 10000 的部门。输出 dept 与平均薪资（别名 avg_salary），按 avg_salary 降序。',
    seedSql: SHOP_SEED,
    checks: ['outEquals("技术,16250|市场,12000")'],
    starterSql: 'SELECT dept, ... FROM employees GROUP BY dept HAVING ...;\n',
    level: 2,
    solution:
      'SELECT dept, AVG(salary) AS avg_salary FROM employees GROUP BY dept HAVING AVG(salary) >= 10000 ORDER BY avg_salary DESC;'
  },

  // ========== 第 2 课：建表与增删改 ==========
  {
    id: 'ex-create-table',
    dialect: 'tsql',
    title: 'CREATE TABLE：建一张 products 表',
    brief:
      '建表 = 定义数据的"货架"：\n\n' +
      '    CREATE TABLE 表名 (\n' +
      '      列名 类型 约束,\n' +
      '      ...\n' +
      '    );\n\n' +
      '类型：SQL Server 用 int / varchar(n) / decimal(10,2) / datetime；' +
      'Oracle 用 NUMBER / VARCHAR2(n) / DATE / CLOB。\n' +
      '约束：PRIMARY KEY 主键、NOT NULL 非空、UNIQUE 唯一。',
    task:
      '建一张 products 表：id 主键、name 非空、price 数字、stock 数字。' +
      '（沙箱里类型写 INTEGER / REAL / TEXT 即可，判题查结构；真实库请按方言写类型。）',
    seedSql: '',
    checks: [
      'created("table", "products")',
      'column("table", "products", "id")',
      'column("table", "products", "name")',
      'column("table", "products", "price")',
      'column("table", "products", "stock")'
    ],
    starterSql: 'CREATE TABLE products (\n  ...\n);\n',
    level: 2,
    solution:
      'CREATE TABLE products (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL,\n  price REAL,\n  stock INTEGER\n);'
  },

  {
    id: 'ex-insert',
    dialect: 'tsql',
    title: 'INSERT：往表里放数据',
    brief:
      '- 指定列插入：`INSERT INTO 表 (列, 列) VALUES (值, 值);`\n' +
      '- 一次插多行：`VALUES (...), (...);`（SQL Server 2008+；Oracle 用 UNION ALL）\n' +
      '- 文本值要加单引号',
    task: '在 products 表插入两条：id=1 "机械键盘" 价格 6400 库存 12；id=2 "降噪耳机" 价格 3500 库存 30。',
    seedSql: 'CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, price REAL, stock INTEGER);',
    checks: [
      'rows("select count(*) from products", "2")',
      'rows("select count(*) from products where id=1 and name=\'机械键盘\' and price=6400 and stock=12", "1")',
      'rows("select count(*) from products where id=2 and name=\'降噪耳机\' and price=3500 and stock=30", "1")'
    ],
    starterSql: 'INSERT INTO products ...\n',
    level: 2,
    solution:
      "INSERT INTO products (id, name, price, stock) VALUES (1, '机械键盘', 6400, 12), (2, '降噪耳机', 3500, 30);"
  },

  {
    id: 'ex-update-delete',
    dialect: 'tsql',
    title: 'UPDATE / DELETE：改数据、删数据',
    brief:
      '- `UPDATE 表 SET 列 = 值 WHERE 条件;` —— **忘写 WHERE 就改全表**，新手第一大坑\n' +
      '- `DELETE FROM 表 WHERE 条件;` —— 同理，忘 WHERE 删全表\n' +
      '职业习惯：先写 SELECT 看命中哪些行，再换成 UPDATE / DELETE。',
    task:
      '1) 把 name 为"机械键盘"的 price 改成 5999；\n' +
      '2) 删掉 stock < 10 的商品；\n' +
      '3) 查询剩余商品（name, price, stock，按 id 升序）。',
    seedSql:
      'CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, price REAL, stock INTEGER);\n' +
      "INSERT INTO products VALUES (1, '机械键盘', 6400, 12), (2, '降噪耳机', 3500, 5), (3, '路由器', 299, 40);",
    checks: ['outEquals("机械键盘,5999,12|路由器,299,40")'],
    starterSql: 'UPDATE ...\nDELETE ...\nSELECT ...\n',
    level: 3,
    solution:
      "UPDATE products SET price = 5999 WHERE name = '机械键盘';\n" +
      'DELETE FROM products WHERE stock < 10;\n' +
      'SELECT name, price, stock FROM products ORDER BY id;'
  },

  // ========== 第 3 课：JOIN 与子查询 ==========
  {
    id: 'ex-join',
    dialect: 'tsql',
    title: 'JOIN：把两张表拼起来',
    brief:
      '真实业务数据分散在多张表，JOIN 用公共列拼成一行视图。\n\n' +
      '    FROM 表a JOIN 表b ON a.列 = b.列\n\n' +
      '- INNER JOIN：只保留两边都匹配的行\n' +
      '- LEFT JOIN：左表全保留，右表没匹配补 NULL\n\n' +
      '统计"每客户总额"这类场景，必须 LEFT JOIN + 聚合 + COALESCE 兜 0。',
    task:
      '查询每个客户的姓名和他所有已付款(paid)订单的金额合计；每个客户都要出现，没订单的合计按 0。' +
      '输出 customer, total，按 total 降序。',
    seedSql: ORDERS_FULL,
    checks: [
      'outEquals("深圳远航物流,46700|北京华信科技,29999|上海云启网络,16560|广州星联电子,0")'
    ],
    starterSql:
      'SELECT c.name AS customer, COALESCE(SUM(CASE WHEN o.status=\'paid\' THEN o.amount END), 0) AS total\n' +
      'FROM customers c LEFT JOIN orders o ON o.customer_id = c.id\nGROUP BY c.name ORDER BY total DESC;\n',
    level: 3,
    solution:
      "SELECT c.name AS customer, COALESCE(SUM(CASE WHEN o.status = 'paid' THEN o.amount END), 0) AS total " +
      'FROM customers c LEFT JOIN orders o ON o.customer_id = c.id GROUP BY c.name ORDER BY total DESC;'
  },

  {
    id: 'ex-subquery',
    dialect: 'tsql',
    title: '子查询：在条件里再查一次',
    brief:
      'WHERE 里可以直接放一个 SELECT（子查询）：\n' +
      '- `IN (SELECT ...)` 值在子查询结果里\n' +
      '- 与聚合比较：`salary > (SELECT AVG(salary) ...)`\n' +
      '子查询必须先出结果，外层才能过滤。',
    task: '找出工资高于全公司平均工资的员工（输出 name, salary，按 salary 降序）。',
    seedSql: SHOP_SEED,
    checks: ['outEquals("赵敏,17500|王强,15000")'],
    starterSql: 'SELECT ... FROM employees WHERE salary > (...);\n',
    level: 3,
    solution:
      'SELECT name, salary FROM employees WHERE salary > (SELECT AVG(salary) FROM employees) ORDER BY salary DESC;'
  },

  // ========== 第 4 课：方言差异 ==========
  {
    id: 'ex-top-vs-rownum',
    dialect: 'oracle',
    title: '取前 3 名：ROWNUM 的正确姿势',
    brief:
      '**最经典的方言差异。** 取前 N 行：\n' +
      '- SQL Server：`SELECT TOP 3 ...`\n' +
      '- Oracle：`... WHERE ROWNUM <= 3`\n' +
      '- 现代标准（两库 12c+）：`SELECT ... ORDER BY ... FETCH FIRST 3 ROWS ONLY`\n\n' +
      '陷阱：`ROWNUM` 在排序前就编号了，所以要先排序、再在外层限制行数。',
    task: '用 Oracle 的 ROWNUM 写法，取工资最高的前 3 名（输出 name, salary，按 salary 降序）。',
    seedSql: SHOP_SEED,
    checks: ['outEquals("赵敏,17500|王强,15000|陈晨,12000")', 'match("(?i)ROWNUM")'],
    starterSql: 'SELECT name, salary FROM (SELECT name, salary FROM employees ORDER BY salary DESC) WHERE ROWNUM <= 3;\n',
    level: 3,
    solution:
      'SELECT name, salary FROM (SELECT name, salary FROM employees ORDER BY salary DESC) WHERE ROWNUM <= 3;'
  },
  {
    id: 'ex-nvl',
    dialect: 'oracle',
    title: 'NULL 处理：NVL / ISNULL / COALESCE',
    brief:
      'NULL 表示"没有值"，直接参与运算结果是 NULL，常需要兜底：\n' +
      '- Oracle：`NVL(列, 替代值)`\n' +
      '- SQL Server：`ISNULL(列, 替代值)`\n' +
      '- 通用标准：`COALESCE(列, 替代值)`（两库都认识，优先用）',
    task:
      'orders 表 discount 列是可空的。查询每个订单的实付金额 = amount - NVL(discount, 0)，' +
      '输出 id, 实付金额（别名 paid），按 id 升序。',
    seedSql: ORDERS_NULL,
    checks: [
      'outEquals("101,29999|102,15600|103,899|104,6300|105,43200|106,710|107,12800|108,3400")'
    ],
    starterSql: 'SELECT id, amount - NVL(discount, 0) AS paid FROM orders ORDER BY id;\n',
    level: 2,
    solution: 'SELECT id, amount - NVL(discount, 0) AS paid FROM orders ORDER BY id;'
  },

  // ========== 第 5 课：PL/SQL ==========
  {
    id: 'ex-plsql-block',
    dialect: 'plsql',
    title: 'PL/SQL：第一个匿名块',
    brief:
      'PL/SQL 是 Oracle 的过程语言：把"多条 SQL + 流程控制"打包。\n\n' +
      '    DECLARE\n' +
      '      变量 类型;\n' +
      'BEGIN\n' +
      '      语句;              -- 每条以 ; 结尾\n' +
      'EXCEPTION\n' +
      '      WHEN 异常 THEN ...;\n' +
      'END;\n' +
      '/\n\n' +
      '沙箱不执行 PL/SQL，本练习按结构判分。',
    task:
      '写匿名块：声明 v_cnt NUMBER；SELECT COUNT(*) INTO v_cnt FROM employees；' +
      'DBMS_OUTPUT.PUT_LINE 打印它。需含 DECLARE / BEGIN / END 结构。',
    seedSql: '',
    checks: [
      'match("(?i)DECLARE")',
      'match("(?i)SELECT\\s+COUNT\\(\\*\\)\\s+INTO\\s+v_cnt")',
      'match("(?i)DBMS_OUTPUT.PUT_LINE")',
      'match("(?i)END\\s*;")'
    ],
    starterSql: 'DECLARE\n  ...  -- 声明变量\nBEGIN\n  ...\nEND;\n/\n',
    level: 4,
    noExecute: true,
    solution:
      "DECLARE\n  v_cnt NUMBER;\nBEGIN\n  SELECT COUNT(*) INTO v_cnt FROM employees;\n  DBMS_OUTPUT.PUT_LINE('员工数: ' || v_cnt);\nEND;\n/"
  },
  {
    id: 'ex-plsql-loop',
    dialect: 'plsql',
    title: 'PL/SQL：FOR 循环 + IF 调薪',
    brief:
      '过程化循环与分支：\n\n' +
      '    FOR i IN (SELECT ...) LOOP\n' +
      '      IF 条件 THEN ... END IF;\n' +
      '    END LOOP;\n\n' +
      '经典场景：给高薪员工自动加薪 10%。',
    task:
      '写 PL/SQL：FOR i IN (SELECT id FROM employees) LOOP 遍历员工，IF 工资 >= 15000 ' +
      '则 UPDATE 该行 salary 加 10%（salary = salary * 1.1 WHERE id = i）。按结构判分。',
    seedSql: '',
    checks: [
      'match("(?i)FOR\\s+\\w+\\s+IN\\s*\\(\\s*SELECT\\s+id\\s+FROM\\s+employees\\s*\\)\\s+LOOP")',
      'match("(?i)IF\\s+\\w+\\s*>=\\s*15000\\s+THEN")',
      'match("(?i)UPDATE\\s+employees\\s+SET\\s+salary\\s*=\\s*salary\\s*\\*\\s*1\\.?1\\s+WHERE\\s+id\\s*=\\s*\\w+")',
      'match("(?i)END\\s+LOOP")'
    ],
    starterSql:
      'FOR i IN (SELECT id FROM employees) LOOP\n  IF ... THEN\n    UPDATE ...;\n  END IF;\nEND LOOP;\n',
    level: 5,
    noExecute: true,
    solution:
      'FOR i IN (SELECT id FROM employees) LOOP\n' +
      '  IF i >= 15000 THEN\n' +
      '    UPDATE employees SET salary = salary * 1.1 WHERE id = i;\n' +
      '  END IF;\n' +
      'END LOOP;'
  }
];

export const EX_MAP: Record<string, Exercise> = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));

/** 课程结构：按学习顺序组织练习 */
export interface Lesson {
  id: string;
  title: string;
  dialect: Dialect;
  content: string;
  exerciseIds: string[];
}

export const CURRICULUM: Lesson[] = [
  {
    id: 'l1',
    title: '第 1 课 · SELECT：从数据库取数据',
    dialect: 'tsql',
    content:
      'SELECT 是所有查询的起点。按难度递进：\n\n' +
      '1. 全表查询（`*`）\n' +
      '2. WHERE 条件过滤（=、>、BETWEEN、IN、LIKE、OR）\n' +
      '3. 聚合与 GROUP BY / HAVING\n\n' +
      '口诀：**先确定"哪张表"，再确定"要哪几列"，最后才是"什么条件"。**',
    exerciseIds: ['ex-first-select', 'ex-where', 'ex-between-in', 'ex-aggregate']
  },
  {
    id: 'l2',
    title: '第 2 课 · 建表与增删改（DDL/DML）',
    dialect: 'tsql',
    content:
      '数据库日常：建表（CREATE TABLE）、插（INSERT）、改（UPDATE）、删（DELETE）。\n\n' +
      '- 类型选择：整数 int / NUMBER，字符串 varchar，金额 decimal / NUMBER(10,2)\n' +
      '- **UPDATE / DELETE 永远先写 WHERE 再执行**\n' +
      '- 用 SELECT 预检命中范围，是职业习惯',
    exerciseIds: ['ex-create-table', 'ex-insert', 'ex-update-delete']
  },
  {
    id: 'l3',
    title: '第 3 课 · JOIN 与子查询',
    dialect: 'tsql',
    content:
      '真实数据分散在多张表。JOIN 是 SQL 的灵魂：\n\n' +
      '- INNER JOIN：两边都有才保留\n' +
      '- LEFT JOIN：左表全保留（统计"每人订单数"必备）\n' +
      '- 子查询：WHERE 里再套一个 SELECT\n\n' +
      '学会 JOIN，80% 的业务报表都能写了。',
    exerciseIds: ['ex-join', 'ex-subquery']
  },
  {
    id: 'l4',
    title: '第 4 课 · SQL Server vs Oracle 差异速查',
    dialect: 'oracle',
    content:
      '两套方言最常见的"翻车点"：\n\n' +
      '| 场景 | SQL Server | Oracle |\n| --- | --- | --- |\n' +
      '| 取前 N 行 | TOP N | ROWNUM <= N / FETCH FIRST |\n' +
      '| NULL 兜底 | ISNULL | NVL |\n| 当前时间 | GETDATE() | SYSDATE |\n' +
      '| 字符串拼接 | + | \|\| 或 CONCAT |\n\n' +
      '通用标准写法（两库都支持）优先：COALESCE、FETCH FIRST。',
    exerciseIds: ['ex-top-vs-rownum', 'ex-nvl']
  },
  {
    id: 'l5',
    title: '第 5 课 · PL/SQL 入门（Oracle 过程语言）',
    dialect: 'plsql',
    content:
      'PL/SQL 让 Oracle 能写"业务逻辑"，而不只是查数据：\n\n' +
      '- 匿名块：DECLARE ... BEGIN ... END\n' +
      '- 流程控制：IF / CASE / FOR / WHILE / LOOP\n' +
      '- 异常处理：EXCEPTION WHEN ...\n\n' +
      'SQL Server 对应 T-SQL（BATCH + IF / WHILE）。本练习按结构判分。',
    exerciseIds: ['ex-plsql-block', 'ex-plsql-loop']
  },
  {
    id: 'l6',
    title: '第 6 课 · 连接真实数据库（动手）',
    dialect: 'tsql',
    content:
      '学够了，去连真库：\n\n' +
      '1. 打开右侧"连接"页签\n' +
      '2. 选类型（SQL Server / Oracle），填服务器、端口、库名、账号密码\n' +
      '3. 点"测试连接"，成功后可浏览数据库里的表与对象\n' +
      '4. 在查询编辑器跑你写过的 SELECT，和沙箱结果对照\n\n' +
      '**没有数据库？** 沙箱里学的语句（除方言特有函数）都能粘到真库验证。' +
      'SQL Server 可用 [LocalDB](https://learn.microsoft.com/sql/database-engine/configure-windows/sql-server-express-localdb) 免费体验。',
    exerciseIds: []
  }
];
