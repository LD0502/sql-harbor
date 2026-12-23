// 课程 + 练习数据（内容主体）。
// 练习判题由主进程执行：seed 建数据 -> 学员 SQL -> checks 断言。
//
// checks DSL（主进程 parseCheck）：
//   outEquals("期望值矩阵")   重新执行学员那条 SELECT，逐格比对；行用 | 分、列用 , 分
//   rows("sql", 期望值)       对数据库当前状态跑一条独立查询，取第一格比对
//   created("table", 名)      建表类断言
//   column("table", 表, 列)  列结构断言
//   match("正则")            文本结构判定（不能直接执行的语句用它，配合 noExecute）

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

// 「教务系统」题库的种子数据（第 6 课 27 题共用；练习沙箱彼此隔离，seed 自包含）。
// 数据设计要点（各题答案可确定性验证）：
// - 学号/课程号/工号用 TEXT（'001' 样式），与题面一致
// - 007 号未选课（左连接 / NOT IN 题）；005 号 301 课程缺考（Grade = NULL）
// - 05 号教师刘洋职称 NULL（"职称不为空"题）
// - 课程均分：101=94、201=85、301=81、401=78（均为整数）
// - 教师整体均分（该教师所教全部课程所有成绩的平均）：李强(02)=89、张三丰(01)=81、王芳(03)=78
//   → 唯一"课程均分高于教师整体均分"的课程是 101（94>89）；张三丰/王芳各只教一门课，课程均分=整体均分（严格大于不成立）
// - 学生均分：001=88、002=90、003=95、004=86、005=68（≤70 被过滤）、006=71.5，互不并列
const UNIS = `
CREATE TABLE Department (
  DeptNo TEXT PRIMARY KEY,
  DeptName TEXT NOT NULL,
  Location TEXT
);
INSERT INTO Department VALUES ('1', '计算机系', 'C 楼');
INSERT INTO Department VALUES ('2', '数学系', 'A 楼');
INSERT INTO Department VALUES ('3', '物理系', 'B 楼');

CREATE TABLE Teacher (
  Tno TEXT PRIMARY KEY,
  Tname TEXT NOT NULL,
  Prof TEXT,
  DeptNo TEXT,
  FOREIGN KEY (DeptNo) REFERENCES Department(DeptNo)
);
INSERT INTO Teacher VALUES ('01', '张三丰', 'Professor', '2');
INSERT INTO Teacher VALUES ('02', '李强', 'AssociateProfessor', '1');
INSERT INTO Teacher VALUES ('03', '王芳', 'Lecturer', '3');
INSERT INTO Teacher VALUES ('04', '赵磊', 'Lecturer', '1');
INSERT INTO Teacher VALUES ('05', '刘洋', NULL, NULL);

CREATE TABLE Student (
  Sno TEXT PRIMARY KEY,
  Sname TEXT NOT NULL,
  Ssex TEXT CHECK (Ssex IN ('男', '女')),
  Sclass TEXT NOT NULL,
  Nation TEXT NOT NULL DEFAULT '汉族'
);
INSERT INTO Student VALUES ('001', '张三', '男', '202601', '汉族');
INSERT INTO Student VALUES ('002', '李四', '女', '202602', '汉族');
INSERT INTO Student VALUES ('003', '王五', '男', '202601', '汉族');
INSERT INTO Student VALUES ('004', '赵六', '女', '202602', '汉族');
INSERT INTO Student VALUES ('005', '钱七', '男', '202603', '汉族');
INSERT INTO Student VALUES ('006', '孙八', '女', '202603', '汉族');
INSERT INTO Student VALUES ('007', '周九', '男', '202603', '汉族');

CREATE TABLE Course (
  Cno TEXT PRIMARY KEY,
  Cname TEXT NOT NULL,
  Tno TEXT,
  FOREIGN KEY (Tno) REFERENCES Teacher(Tno)
);
INSERT INTO Course VALUES ('101', '数据库', '02');
INSERT INTO Course VALUES ('201', 'Java 程序设计', '02');
INSERT INTO Course VALUES ('301', '线性代数', '01');
INSERT INTO Course VALUES ('401', '操作系统', '03');

CREATE TABLE Score (
  Sno TEXT NOT NULL,
  Cno TEXT NOT NULL,
  Grade REAL,
  PRIMARY KEY (Sno, Cno),
  FOREIGN KEY (Sno) REFERENCES Student(Sno),
  FOREIGN KEY (Cno) REFERENCES Course(Cno)
);
INSERT INTO Score VALUES ('001', '101', 92);
INSERT INTO Score VALUES ('001', '201', 95);
INSERT INTO Score VALUES ('001', '401', 77);
INSERT INTO Score VALUES ('002', '101', 95);
INSERT INTO Score VALUES ('002', '201', 90);
INSERT INTO Score VALUES ('002', '301', 85);
INSERT INTO Score VALUES ('003', '101', 98);
INSERT INTO Score VALUES ('003', '201', 96);
INSERT INTO Score VALUES ('003', '301', 91);
INSERT INTO Score VALUES ('004', '101', 91);
INSERT INTO Score VALUES ('004', '201', 88);
INSERT INTO Score VALUES ('004', '401', 79);
INSERT INTO Score VALUES ('005', '201', 56);
INSERT INTO Score VALUES ('005', '301', NULL);
INSERT INTO Score VALUES ('005', '401', 80);
INSERT INTO Score VALUES ('006', '301', 67);
INSERT INTO Score VALUES ('006', '401', 76);
`;

// 008 号学生（仅学生记录，无成绩）：题库 23 改班级用
const UNIS_008 = UNIS + `
INSERT INTO Student VALUES ('008', '王小明', '男', '202601', '汉族');
`;

// DML 删除题在 UNIS_008 基础上再挂一条成绩（演示外键影响：先删 Score 再删 Student）
const UNIS_DML = UNIS_008 + `
INSERT INTO Score VALUES ('008', '101', 87);
`;

// 「医院系统」题库种子（13 题共用；练习沙箱彼此隔离，seed 自包含）。
// 数据设计要点（各题答案可确定性验证）：
// - 医生 006 孙浩职称为 NULL（IS NOT NULL 题）；患者 1005 周婷婷电话 NULL（LIKE 题被自然排除）
// - 医生均费：001=340、002=265、003=875、004=640、005=300；全院均费 487.5
//   → "高于全院均费"只有 003/004；"均费 > 400"也只有 003/004
// - 患者 1006 吴芳从未就诊（LEFT JOIN 计数 0 用）
const HOSP = `
CREATE TABLE Department (
  DeptNo TEXT PRIMARY KEY,
  DeptName TEXT NOT NULL,
  Building TEXT
);
INSERT INTO Department VALUES ('01', '内科', 'A栋');
INSERT INTO Department VALUES ('02', '外科', 'B栋');
INSERT INTO Department VALUES ('03', '儿科', 'B栋');

CREATE TABLE Doctor (
  DrNo TEXT PRIMARY KEY,
  DrName TEXT NOT NULL,
  Title TEXT,
  DeptNo TEXT,
  FOREIGN KEY (DeptNo) REFERENCES Department(DeptNo)
);
INSERT INTO Doctor VALUES ('001', '张伟明', '主任医师', '01');
INSERT INTO Doctor VALUES ('002', '李芳', '副主任医师', '01');
INSERT INTO Doctor VALUES ('003', '王刚', '主治医师', '02');
INSERT INTO Doctor VALUES ('004', '陈静', '主治医师', '02');
INSERT INTO Doctor VALUES ('005', '赵雪', '副主任医师', '03');
INSERT INTO Doctor VALUES ('006', '孙浩', NULL, '03');

CREATE TABLE Patient (
  PtNo TEXT PRIMARY KEY,
  PtName TEXT NOT NULL,
  Gender TEXT CHECK (Gender IN ('男', '女')),
  Phone TEXT
);
INSERT INTO Patient VALUES ('1001', '刘敏', '女', '13800000001');
INSERT INTO Patient VALUES ('1002', '陈大壮', '男', '13800000002');
INSERT INTO Patient VALUES ('1003', '王小雨', '女', '13800000003');
INSERT INTO Patient VALUES ('1004', '李国强', '男', '13800000004');
INSERT INTO Patient VALUES ('1005', '周婷婷', '女', NULL);
INSERT INTO Patient VALUES ('1006', '吴芳', '女', '13800000006');

CREATE TABLE Consultation (
  VisitNo TEXT PRIMARY KEY,
  PtNo TEXT NOT NULL,
  DrNo TEXT NOT NULL,
  VisitDate TEXT NOT NULL,
  Fee REAL NOT NULL,
  FOREIGN KEY (PtNo) REFERENCES Patient(PtNo),
  FOREIGN KEY (DrNo) REFERENCES Doctor(DrNo)
);
INSERT INTO Consultation VALUES ('V001', '1001', '001', '2026-01-05', 260);
INSERT INTO Consultation VALUES ('V002', '1002', '003', '2026-01-06', 800);
INSERT INTO Consultation VALUES ('V003', '1003', '005', '2026-01-08', 300);
INSERT INTO Consultation VALUES ('V004', '1004', '002', '2026-01-10', 150);
INSERT INTO Consultation VALUES ('V005', '1001', '002', '2026-01-12', 380);
INSERT INTO Consultation VALUES ('V006', '1005', '001', '2026-01-15', 420);
INSERT INTO Consultation VALUES ('V007', '1002', '004', '2026-01-18', 640);
INSERT INTO Consultation VALUES ('V008', '1003', '003', '2026-01-20', 950);
`;

// 「公司 OA 系统」题库种子（13 题共用）。
// 数据设计要点：
// - 已批准请假天数：E001=5、E002=3、E004=5（2+3）、E005=1、E006=7、E007=3；E003 已批准为 0（pending 不算）
//   → 人均（6 人有批准记录）平均 4 → 高于平均的：E006(7)、E001(5)、E004(5)
// - 请假单 A005 已拒绝、A007 待审批：统计"已批准"时自然排除（新手坑）
// - 项目预算：D01=1300000、D02=120000、D03=0
const OA = `
CREATE TABLE Department (
  DeptNo TEXT PRIMARY KEY,
  DeptName TEXT NOT NULL
);
INSERT INTO Department VALUES ('D01', '研发部');
INSERT INTO Department VALUES ('D02', '市场部');
INSERT INTO Department VALUES ('D03', '行政部');

CREATE TABLE Employee (
  EmpNo TEXT PRIMARY KEY,
  EmpName TEXT NOT NULL,
  Gender TEXT CHECK (Gender IN ('男', '女')),
  DeptNo TEXT,
  HireDate TEXT NOT NULL,
  FOREIGN KEY (DeptNo) REFERENCES Department(DeptNo)
);
INSERT INTO Employee VALUES ('E001', '高翔', '男', 'D01', '2023-03-01');
INSERT INTO Employee VALUES ('E002', '林小梅', '女', 'D01', '2023-06-15');
INSERT INTO Employee VALUES ('E003', '郑凯', '男', 'D01', '2024-01-10');
INSERT INTO Employee VALUES ('E004', '何静', '女', 'D02', '2022-09-01');
INSERT INTO Employee VALUES ('E005', '马跃', '男', 'D02', '2024-05-20');
INSERT INTO Employee VALUES ('E006', '秦岚', '女', 'D03', '2021-11-11');
INSERT INTO Employee VALUES ('E007', '邓超群', '男', 'D03', '2024-08-01');
INSERT INTO Employee VALUES ('E008', '王磊', '男', 'D01', '2026-03-01');

CREATE TABLE Project (
  ProjNo TEXT PRIMARY KEY,
  ProjName TEXT NOT NULL,
  DeptNo TEXT,
  Budget REAL,
  FOREIGN KEY (DeptNo) REFERENCES Department(DeptNo)
);
INSERT INTO Project VALUES ('P1', 'CRM 系统', 'D01', 500000);
INSERT INTO Project VALUES ('P2', '官网改版', 'D02', 120000);
INSERT INTO Project VALUES ('P3', '数据中台', 'D01', 800000);

CREATE TABLE Leave (
  ApplyNo TEXT PRIMARY KEY,
  EmpNo TEXT NOT NULL,
  Type TEXT NOT NULL,
  Days REAL NOT NULL,
  Status TEXT NOT NULL CHECK (Status IN ('approved', 'pending', 'rejected')),
  FOREIGN KEY (EmpNo) REFERENCES Employee(EmpNo)
);
INSERT INTO Leave VALUES ('A001', 'E001', 'annual', 5, 'approved');
INSERT INTO Leave VALUES ('A002', 'E002', 'annual', 3, 'approved');
INSERT INTO Leave VALUES ('A003', 'E004', 'personal', 2, 'approved');
INSERT INTO Leave VALUES ('A004', 'E005', 'sick', 1, 'approved');
INSERT INTO Leave VALUES ('A005', 'E001', 'personal', 2, 'rejected');
INSERT INTO Leave VALUES ('A006', 'E006', 'annual', 7, 'approved');
INSERT INTO Leave VALUES ('A007', 'E003', 'sick', 4, 'pending');
INSERT INTO Leave VALUES ('A008', 'E004', 'annual', 3, 'approved');
INSERT INTO Leave VALUES ('A009', 'E007', 'personal', 3, 'approved');
`;

// 「银行系统」题库种子（13 题共用）。
// 数据设计要点（各题答案可确定性验证）：
// - 账户余额：A1001=52000、A1002=8800、A1003=156000、A1004=2300.5、A1005=4700；平均 44760.1
//   → 高于平均的只有 A1001 / A1003
// - 各账户净额（进-出）：A1001=8800、A1002=2500、A1003=-6000、A1004=0、A1005=25000
//   → 分行净额：B01=36300（>0）、B02=-6000（压轴题唯一通过者）
// - 存款（in）：T08 25000、T02 12000、T04 4000、T06 980.5（TOP 3 用）
const BANK = `
CREATE TABLE Branch (
  BrNo TEXT PRIMARY KEY,
  BrName TEXT NOT NULL,
  City TEXT NOT NULL
);
INSERT INTO Branch VALUES ('B01', '朝阳支行', '北京');
INSERT INTO Branch VALUES ('B02', '天河支行', '广州');

CREATE TABLE Account (
  AcctNo TEXT PRIMARY KEY,
  AcctName TEXT NOT NULL,
  BrNo TEXT NOT NULL,
  Balance REAL,
  FOREIGN KEY (BrNo) REFERENCES Branch(BrNo)
);
INSERT INTO Account VALUES ('A1001', '王建国', 'B01', 52000);
INSERT INTO Account VALUES ('A1002', '李思远', 'B01', 8800);
INSERT INTO Account VALUES ('A1003', '张慧敏', 'B02', 156000);
INSERT INTO Account VALUES ('A1004', '陈志强', 'B02', 2300.5);
INSERT INTO Account VALUES ('A1005', '赵一楠', 'B01', 4700);
INSERT INTO Account VALUES ('A1006', '孙丽娜', 'B02', 3000);

CREATE TABLE Txn (
  TxnNo TEXT PRIMARY KEY,
  AcctNo TEXT NOT NULL,
  TxnType TEXT NOT NULL CHECK (TxnType IN ('in', 'out')),
  Amount REAL NOT NULL,
  TxnDate TEXT NOT NULL,
  FOREIGN KEY (AcctNo) REFERENCES Account(AcctNo)
);
INSERT INTO Txn VALUES ('T01', 'A1001', 'out', 3200, '2026-02-10');
INSERT INTO Txn VALUES ('T02', 'A1001', 'in', 12000, '2026-02-03');
INSERT INTO Txn VALUES ('T03', 'A1002', 'out', 1500, '2026-02-11');
INSERT INTO Txn VALUES ('T04', 'A1002', 'in', 4000, '2026-02-14');
INSERT INTO Txn VALUES ('T05', 'A1003', 'out', 6000, '2026-02-08');
INSERT INTO Txn VALUES ('T06', 'A1004', 'in', 980.5, '2026-02-15');
INSERT INTO Txn VALUES ('T07', 'A1004', 'out', 980.5, '2026-02-09');
INSERT INTO Txn VALUES ('T08', 'A1005', 'in', 25000, '2026-02-22');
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

  // ========== 第 6 课：SQL Server 教务系统题库（27 题） ==========
  // 统一语境：5 张表（Department/Teacher/Student/Course/Score），T-SQL。
  // 说明：题面里的 学号/姓名/性别/班级/民族 对应 Student(Sno,Sname,Ssex,Sclass,Nation)；
  // 课程号/课程名/教师 对应 Course(Cno,Cname,Tno)；成绩对应 Score(Sno,Cno,Grade)。
  {
    id: 'ex-unis-01-students',
    dialect: 'tsql',
    title: '题库 01：所有学生的学号、姓名、班级',
    brief: '基础 SELECT：多列投影 + 排序（`ORDER BY` 缺省升序）。',
    task: '查询所有学生的学号、姓名、班级，按学号升序。',
    seedSql: UNIS,
    checks: [
      'outEquals("001,张三,202601|002,李四,202602|003,王五,202601|004,赵六,202602|005,钱七,202603|006,孙八,202603|007,周九,202603")'
    ],
    starterSql: 'SELECT ...\nFROM Student\nORDER BY ...;\n',
    level: 1,
    solution: 'SELECT Sno, Sname, Sclass FROM Student ORDER BY Sno;'
  },
  {
    id: 'ex-unis-02-female-all',
    dialect: 'tsql',
    title: '题库 02：女学生的全部信息',
    brief: '`SELECT *` 取整行；WHERE 等值过滤文本列。',
    task: '查询所有女学生的全部信息（所有列）。',
    seedSql: UNIS,
    checks: [
      'outEquals("002,李四,女,202602,汉族|004,赵六,女,202602,汉族|006,孙八,女,202603,汉族")'
    ],
    starterSql: 'SELECT * FROM Student WHERE ...;\n',
    level: 1,
    solution: "SELECT * FROM Student WHERE Ssex = '女';"
  },
  {
    id: 'ex-unis-03-prof-teachers',
    dialect: 'tsql',
    title: '题库 03：职称不为空的教师',
    brief: 'NULL 语义：`Prof = \'Professor\'` 取不出职称，必须用 `IS NOT NULL`（NULL 参与任何比较都是 NULL，不是 true）。',
    task: '查询所有职称（Prof）不为空的教师姓名和职称。',
    seedSql: UNIS,
    checks: [
      'outEquals("张三丰,Professor|李强,AssociateProfessor|王芳,Lecturer|赵磊,Lecturer")'
    ],
    starterSql: 'SELECT ... FROM Teacher WHERE ...;\n',
    level: 1,
    solution: 'SELECT Tname, Prof FROM Teacher WHERE Prof IS NOT NULL;'
  },
  {
    id: 'ex-unis-04-course-names',
    dialect: 'tsql',
    title: '题库 04：课程表中所有课程名称',
    brief: '投影单列 + DISTINCT 去重（课程名天然唯一，DISTINCT 是防御性写法）。',
    task: '查询课程表中所有课程名称（去重，按课程号排序）。',
    seedSql: UNIS,
    checks: [
      'outEquals("数据库|Java 程序设计|线性代数|操作系统")'
    ],
    starterSql: 'SELECT ... FROM Course ...;\n',
    level: 1,
    solution: 'SELECT DISTINCT Cname FROM Course ORDER BY Cno;'
  },
  {
    id: 'ex-unis-05-grade90',
    dialect: 'tsql',
    title: '题库 05：成绩 ≥ 90 的记录',
    brief: '数值比较 `>=`；结果排序让输出确定。',
    task: '查询成绩表中成绩大于等于 90 分的记录，显示学号、课程号、成绩（按课程号、学号升序）。',
    seedSql: UNIS,
    checks: [
      'outEquals("001,101,92|002,101,95|003,101,98|004,101,91|001,201,95|002,201,90|003,201,96|003,301,91")'
    ],
    starterSql: 'SELECT ... FROM Score WHERE ... ORDER BY ...;\n',
    level: 2,
    solution: 'SELECT Sno, Cno, Grade FROM Score WHERE Grade >= 90 ORDER BY Cno, Sno;'
  },
  {
    id: 'ex-unis-06-order-by',
    dialect: 'tsql',
    title: '题库 06：多字段排序（班级升序 + 学号降序）',
    brief: '多键排序：`ORDER BY a ASC, b DESC`——先按第一个键分组，组内再按第二个键排。',
    task: '查询学生信息，结果按班级升序排列，同一个班级按学号降序（显示学号、姓名、班级）。',
    seedSql: UNIS,
    checks: [
      'outEquals("003,王五,202601|001,张三,202601|004,赵六,202602|002,李四,202602|007,周九,202603|006,孙八,202603|005,钱七,202603")'
    ],
    starterSql: 'SELECT ... FROM Student ORDER BY ... ASC, ... DESC;\n',
    level: 2,
    solution: 'SELECT Sno, Sname, Sclass FROM Student ORDER BY Sclass ASC, Sno DESC;'
  },
  {
    id: 'ex-unis-07-count',
    dialect: 'tsql',
    title: '题库 07：统计学生总数',
    brief: '`COUNT(*)` 数行；`COUNT(列)` 只数该列非 NULL 的值。统计行数用 COUNT(*)。',
    task: '统计一共有多少名学生。',
    seedSql: UNIS,
    checks: ['rows("SELECT COUNT(*) FROM Student", "7")'],
    starterSql: 'SELECT ...\nFROM Student;\n',
    level: 2,
    solution: 'SELECT COUNT(*) AS 学生总数 FROM Student;'
  },
  {
    id: 'ex-unis-08-course-avg',
    dialect: 'tsql',
    title: '题库 08：每门课程的平均分',
    brief: '`GROUP BY` + 聚合：AVG 自动忽略 NULL（缺考成绩不参与平均）。',
    task: '查询每门课程的平均分，输出课程号、平均分（按课程号排序）。',
    seedSql: UNIS,
    checks: [
      'rows("SELECT COUNT(*) FROM (SELECT Cno FROM Score GROUP BY Cno HAVING AVG(Grade) BETWEEN 93.9 AND 94.1)", "1")',
      'rows("SELECT COUNT(*) FROM (SELECT Cno FROM Score GROUP BY Cno HAVING AVG(Grade) BETWEEN 84.9 AND 85.1)", "1")',
      'rows("SELECT COUNT(*) FROM (SELECT Cno FROM Score GROUP BY Cno HAVING AVG(Grade) BETWEEN 80.9 AND 81.1)", "1")',
      'rows("SELECT COUNT(*) FROM (SELECT Cno FROM Score GROUP BY Cno HAVING AVG(Grade) BETWEEN 77.9 AND 78.1)", "1")'
    ],
    starterSql: 'SELECT Cno, ...\nFROM Score\nGROUP BY Cno\nORDER BY Cno;\n',
    level: 2,
    solution: 'SELECT Cno, AVG(Grade) AS 平均分 FROM Score GROUP BY Cno ORDER BY Cno;'
  },
  {
    id: 'ex-unis-09-like-zhang',
    dialect: 'tsql',
    title: '题库 09：姓「张」的学生（模糊查询）',
    brief: '`LIKE \'张%\'`：`%` 匹配零个或多个字符。姓张 = 姓名第一个字是「张」。',
    task: '查询姓“张”的学生学号和姓名。',
    seedSql: UNIS,
    checks: ['outEquals("001,张三")'],
    starterSql: 'SELECT ...\nFROM Student\nWHERE Sname LIKE ...;\n',
    level: 2,
    solution: "SELECT Sno, Sname FROM Student WHERE Sname LIKE '张%';"
  },
  {
    id: 'ex-unis-10-absent',
    dialect: 'tsql',
    title: '题库 10：缺考记录（成绩为 NULL）',
    brief: 'NULL 判断只能用 `IS NULL` / `IS NOT NULL`；`Grade = NULL` 永远不成立（NULL 比较结果还是 NULL）。',
    task: '查询成绩为空（缺考）的学生学号和对应课程号。',
    seedSql: UNIS,
    checks: ['outEquals("005,301")'],
    starterSql: 'SELECT ...\nFROM Score\nWHERE Grade ...;\n',
    level: 2,
    solution: 'SELECT Sno, Cno FROM Score WHERE Grade IS NULL;'
  },
  {
    id: 'ex-unis-11-cs-teachers',
    dialect: 'tsql',
    title: '题库 11：「计算机系」的教师（两表连接）',
    brief: 'INNER JOIN：教师挂在系别表上，按 `DeptNo` 连接。先想清楚"谁在哪张表"，再决定连接键。',
    task: '查询“计算机系”的教师姓名、职称。',
    seedSql: UNIS,
    checks: [
      'rows("SELECT COUNT(*) FROM Teacher t INNER JOIN Department d ON t.DeptNo = d.DeptNo WHERE d.DeptName = \'计算机系\'", "2")'
    ],
    starterSql: 'SELECT t.Tname, t.Prof\nFROM Teacher t JOIN Department d ON ...\nWHERE ...;\n',
    level: 3,
    solution: "SELECT t.Tname, t.Prof FROM Teacher t JOIN Department d ON t.DeptNo = d.DeptNo WHERE d.DeptName = '计算机系';"
  },
  {
    id: 'ex-unis-12-join-score',
    dialect: 'tsql',
    title: '题库 12：学生 × 成绩（多表 inner join）',
    brief: '三表连接：Student → Score → Course，两个 ON 条件一个都不能少（少一个会变成笛卡尔积）。',
    task: '查询所有学生的学号、姓名，以及他们选修的课程号和成绩（只显示有成绩记录的学生）。',
    seedSql: UNIS,
    checks: [
      'outEquals("001,张三,101,92|001,张三,201,95|001,张三,401,77|002,李四,101,95|002,李四,201,90|002,李四,301,85|003,王五,101,98|003,王五,201,96|003,王五,301,91|004,赵六,101,91|004,赵六,201,88|004,赵六,401,79|005,钱七,201,56|005,钱七,301,|005,钱七,401,80|006,孙八,301,67|006,孙八,401,76")'
    ],
    starterSql: 'SELECT s.Sno, s.Sname, sc.Cno, sc.Grade\nFROM Student s JOIN Score sc ON ... JOIN Course c ON ...;\n',
    level: 3,
    solution:
      'SELECT s.Sno, s.Sname, sc.Cno, sc.Grade ' +
      'FROM Student s JOIN Score sc ON s.Sno = sc.Sno JOIN Course c ON sc.Cno = c.Cno ' +
      'ORDER BY s.Sno, sc.Cno;'
  },
  {
    id: 'ex-unis-13-course-teacher',
    dialect: 'tsql',
    title: '题库 13：课程名称 × 授课教师姓名',
    brief: 'Course.Tno 指向 Teacher：`JOIN Teacher ON Course.Tno = Teacher.Tno`。',
    task: '查询课程名称、授课教师姓名。',
    seedSql: UNIS,
    checks: [
      'outEquals("数据库,李强|Java 程序设计,李强|线性代数,张三丰|操作系统,王芳")'
    ],
    starterSql: 'SELECT c.Cname, t.Tname\nFROM Course c JOIN Teacher t ON ...\nORDER BY c.Cno;\n',
    level: 3,
    solution:
      'SELECT c.Cname, t.Tname FROM Course c JOIN Teacher t ON c.Tno = t.Tno ORDER BY c.Cno;'
  },
  {
    id: 'ex-unis-14-student-001',
    dialect: 'tsql',
    title: '题库 14：学号 001 所选课程名、成绩',
    brief: 'WHERE 过滤 + JOIN：条件可以放在任意一张参与连接的表上。',
    task: '查询学号为 001 的学生所选课程名、成绩。',
    seedSql: UNIS,
    checks: [
      'outEquals("数据库,92|Java 程序设计,95|操作系统,77")'
    ],
    starterSql: 'SELECT c.Cname, sc.Grade\nFROM ... WHERE sc.Sno = \'001\'\nORDER BY c.Cno;\n',
    level: 3,
    solution:
      "SELECT c.Cname, sc.Grade FROM Score sc JOIN Course c ON sc.Cno = c.Cno WHERE sc.Sno = '001' ORDER BY c.Cno;"
  },
  {
    id: 'ex-unis-15-db-students',
    dialect: 'tsql',
    title: '题库 15：选修「数据库」的学生与成绩',
    brief: '按"课程名"筛选要连到 Course 表；条件写在 Cname 上而不是 Cno 上，题目才可读。',
    task: '查询所有选修了“数据库”课程的学生姓名和成绩。',
    seedSql: UNIS,
    checks: [
      'outEquals("张三,92|李四,95|王五,98|赵六,91")'
    ],
    starterSql: 'SELECT s.Sname, sc.Grade\nFROM ... WHERE c.Cname = \'数据库\'\nORDER BY s.Sno;\n',
    level: 3,
    solution:
      "SELECT s.Sname, sc.Grade FROM Student s " +
      "JOIN Score sc ON s.Sno = sc.Sno JOIN Course c ON sc.Cno = c.Cno " +
      "WHERE c.Cname = '数据库' ORDER BY s.Sno;"
  },
  {
    id: 'ex-unis-16-left-join',
    dialect: 'tsql',
    title: '题库 16：所有学生及其选课（LEFT JOIN）',
    brief:
      'LEFT JOIN 左表全保留：没选课的 007 也要出来，Cname 显示 NULL。' +
      '对比第 12 题——INNER JOIN 会把 007 整行丢掉。',
    task: '查询所有学生姓名，以及他们选修课程的名称；没有选课的学生也要显示出来（课程名显示 NULL）。',
    seedSql: UNIS,
    checks: [
      'outEquals("张三,数据库,92|张三,Java 程序设计,95|张三,操作系统,77|李四,数据库,95|李四,Java 程序设计,90|李四,线性代数,85|王五,数据库,98|王五,Java 程序设计,96|王五,线性代数,91|赵六,数据库,91|赵六,Java 程序设计,88|赵六,操作系统,79|钱七,Java 程序设计,56|钱七,线性代数,|钱七,操作系统,80|孙八,线性代数,67|孙八,操作系统,76|周九,,")'
    ],
    starterSql: 'SELECT s.Sname, c.Cname, sc.Grade\nFROM Student s LEFT JOIN Score sc ON ...\n         LEFT JOIN Course c ON ...\nORDER BY s.Sno, c.Cno;\n',
    level: 4,
    solution:
      'SELECT s.Sname, c.Cname, sc.Grade ' +
      'FROM Student s ' +
      'LEFT JOIN Score sc ON s.Sno = sc.Sno ' +
      'LEFT JOIN Course c ON sc.Cno = c.Cno ' +
      'ORDER BY s.Sno, c.Cno;'
  },
  {
    id: 'ex-unis-17-top-course',
    dialect: 'tsql',
    title: '题库 17：平均分最高的课程',
    brief: '对"聚合结果"排序取第一：外层再套一层，`ORDER BY ... DESC` + 限行（SQL Server 用 TOP，标准写法 FETCH FIRST）。',
    task: '查询平均分最高的课程的课程号、课程名称、平均分。',
    seedSql: UNIS,
    checks: [
      'rows("SELECT COUNT(*) FROM Course c WHERE c.Cno IN (SELECT Cno FROM Score GROUP BY Cno HAVING AVG(Grade) BETWEEN 93.9 AND 94.1) AND c.Cname = \'数据库\'", "1")'
    ],
    starterSql: 'SELECT TOP 1 Cno, AVG(Grade) ... FROM Score GROUP BY Cno ORDER BY ... DESC;\n',
    level: 4,
    solution:
      "SELECT c.Cno, c.Cname, sc.avg_g FROM (SELECT Cno, AVG(Grade) AS avg_g FROM Score GROUP BY Cno) sc " +
      "JOIN Course c ON c.Cno = sc.Cno ORDER BY sc.avg_g DESC LIMIT 1;"
  },
  {
    id: 'ex-unis-18-no-course',
    dialect: 'tsql',
    title: '题库 18：没选任何课程的学生',
    brief: '两种等价写法：`NOT IN (子查询)` 或 `LEFT JOIN ... WHERE 右表列 IS NULL`。NOT IN 遇到子查询里有 NULL 会整体失效——这是经典坑。',
    task: '查询没有选修任何课程的学生学号、姓名。',
    seedSql: UNIS,
    checks: ['outEquals("007,周九")'],
    starterSql: 'SELECT Sno, Sname FROM Student WHERE Sno NOT IN (...);\n',
    level: 4,
    solution: "SELECT Sno, Sname FROM Student WHERE Sno NOT IN (SELECT Sno FROM Score);"
  },
  {
    id: 'ex-unis-19-two-courses',
    dialect: 'tsql',
    title: '题库 19：至少选了 2 门课的学生',
    brief: 'GROUP BY + `HAVING COUNT(...) >= 2`：对分组之后的"数量"过滤，WHERE 做不到。',
    task: '查询至少选修了 2 门课的学生学号、姓名、选课门数。',
    seedSql: UNIS,
    checks: [
      'outEquals("001,张三,3|002,李四,3|003,王五,3|004,赵六,3|005,钱七,3|006,孙八,2")'
    ],
    starterSql: 'SELECT s.Sno, s.Sname, COUNT(...)\nFROM Student s JOIN Score ... GROUP BY ... HAVING ...;\n',
    level: 4,
    solution:
      'SELECT s.Sno, s.Sname, COUNT(sc.Cno) AS 选课门数 ' +
      'FROM Student s JOIN Score sc ON s.Sno = sc.Sno ' +
      'GROUP BY s.Sno, s.Sname HAVING COUNT(sc.Cno) >= 2 ORDER BY s.Sno;'
  },
  {
    id: 'ex-unis-20-li-grades',
    dialect: 'tsql',
    title: '题库 20：「李」姓老师所授课程的全部成绩',
    brief: '四表连接链：Teacher → Course → Score → Student。`LIKE \'李%\'` 按姓氏筛选教师。',
    task:
      '查询“李”姓老师所讲授课程的所有学生成绩，输出：教师姓名、课程名、学生姓名、成绩' +
      '（按教师、课程号、学号排序）。',
    seedSql: UNIS,
    checks: [
      'outEquals("李强,数据库,张三,92|李强,数据库,李四,95|李强,数据库,王五,98|李强,数据库,赵六,91|李强,Java 程序设计,张三,95|李强,Java 程序设计,李四,90|李强,Java 程序设计,王五,96|李强,Java 程序设计,赵六,88|李强,Java 程序设计,钱七,56")'
    ],
    starterSql:
      'SELECT t.Tname, c.Cname, s.Sname, sc.Grade\nFROM Teacher t JOIN Course c ON ...\nJOIN Score sc ON ... JOIN Student s ON ... WHERE t.Tname LIKE ...;\n',
    level: 5,
    solution:
      "SELECT t.Tname, c.Cname, s.Sname, sc.Grade " +
      'FROM Teacher t JOIN Course c ON c.Tno = t.Tno ' +
      'JOIN Score sc ON sc.Cno = c.Cno JOIN Student s ON s.Sno = sc.Sno ' +
      "WHERE t.Tname LIKE '李%' ORDER BY t.Tname, c.Cno, s.Sno;"
  },
  {
    id: 'ex-unis-21-create-student',
    dialect: 'tsql',
    title: '题库 21：DDL——建 Student 表（主键 + 检查 + 默认值）',
    brief:
      '三类约束：\n' +
      '- 主键：`学号 INT PRIMARY KEY`（SQL Server）/ `Sno INTEGER PRIMARY KEY`（沙箱）\n' +
      '- 检查：`CHECK (性别 IN (\'男\',\'女\'))`\n' +
      '- 默认：`民族 VARCHAR(20) DEFAULT \'汉族\'`（不写该列时自动填）\n\n' +
      '题面列名对应：学号=Sno、姓名=Sname、性别=Ssex、班级=Sclass、民族=Nation。',
    task:
      '写出创建 Student 表的 SQL 语句，包含：主键约束（学号）、性别检查约束（男/女）、民族默认值约束（默认汉族）。',
    seedSql: '',
    checks: [
      'created("table", "Student")',
      'column("table", "Student", "Sno")',
      'column("table", "Student", "Sname")',
      'column("table", "Student", "Ssex")',
      'column("table", "Student", "Sclass")',
      'column("table", "Student", "Nation")',
      'match("(?i)CHECK\\s*\\(\\s*\\w+\\s+IN\\s*\\(\\s*\'男\'\\s*,\\s*\'女\'\\s*\\)")',
      'match("(?i)DEFAULT\\s+\'汉族\'")'
    ],
    starterSql: 'CREATE TABLE Student (\n  学号 INT PRIMARY KEY,\n  ...\n);\n',
    level: 2,
    solution:
      "CREATE TABLE Student (\n  Sno INT PRIMARY KEY,\n  Sname VARCHAR(50) NOT NULL,\n  Ssex CHAR(2) CHECK (Ssex IN ('男','女')),\n  Sclass VARCHAR(20) NOT NULL,\n  Nation VARCHAR(20) DEFAULT '汉族'\n);"
  },
  {
    id: 'ex-unis-22-insert-student',
    dialect: 'tsql',
    title: '题库 22：DML——插入新学生（008 王小明）',
    brief: 'INSERT 指定列 + VALUES。列顺序要与值一一对应。',
    task: '插入一条新学生记录：学号 008，姓名 王小明，性别 男，班级 202601（民族用默认值，不写该列）。',
    seedSql: UNIS,
    checks: [
      'rows("SELECT COUNT(*) FROM Student WHERE Sno = \'008\' AND Sname = \'王小明\' AND Ssex = \'男\' AND Sclass = \'202601\'", "1")'
    ],
    starterSql: 'INSERT INTO Student (...) VALUES (...);\n',
    level: 2,
    solution: "INSERT INTO Student (Sno, Sname, Ssex, Sclass) VALUES ('008', '王小明', '男', '202601');"
  },
  {
    id: 'ex-unis-23-update-student',
    dialect: 'tsql',
    title: '题库 23：DML——修改 008 的班级',
    brief: 'UPDATE 必带 WHERE，否则全表被改。先用 SELECT 预检命中行。',
    task: '将学号 008 的学生班级修改为 202602（008 已预置在库中）。',
    seedSql: UNIS_008,
    checks: [
      'rows("SELECT COUNT(*) FROM Student WHERE Sno = \'008\' AND Sclass = \'202602\'", "1")'
    ],
    starterSql: 'UPDATE Student SET Sclass = ... WHERE ...;\n',
    level: 2,
    solution: "UPDATE Student SET Sclass = '202602' WHERE Sno = '008';"
  },
  {
    id: 'ex-unis-24-delete-student',
    dialect: 'tsql',
    title: '题库 24：DML——删除 008（注意外键）',
    brief:
      '外键约束（FK）：Score.Sno → Student.Sno。直接删 008 会被拒（他还有成绩记录）——' +
      '**先删引用方的 Score 行，再删 Student 行**。这是生产事故的高频来源。',
    task:
      '008 已在库中且有一条成绩记录（101 课程，87 分）。删除学号 008 的学生记录；' +
      '若直接删除失败，先删除他的成绩记录再删学生。',
    seedSql: UNIS_DML,
    checks: [
      'rows("SELECT COUNT(*) FROM Student WHERE Sno = \'008\'", "0")',
      'rows("SELECT COUNT(*) FROM Score WHERE Sno = \'008\'", "0")'
    ],
    starterSql: 'DELETE FROM Score WHERE ...;\nDELETE FROM Student WHERE ...;\n',
    level: 3,
    solution:
      "DELETE FROM Score WHERE Sno = '008';\nDELETE FROM Student WHERE Sno = '008';"
  },
  {
    id: 'ex-unis-25-per-student',
    dialect: 'tsql',
    title: '题库 25：每位学生的选课统计（平均 > 70）',
    brief:
      '嵌套 + 过滤 + 排序一条龙：子查询按学生聚合出"门数/最高/最低/平均"，外层 HAVING/WHERE 过滤平均分 > 70，最后 ORDER BY 平均分 DESC。' +
      'INNER JOIN 保证"只统计有选课记录的学生"。',
    task:
      '查询每一位学生的学号、姓名、选课门数、最高分、最低分、平均分；只统计有选课记录的学生，' +
      '并且过滤出平均分大于 70 的结果，按平均分降序排序。',
    seedSql: UNIS,
    checks: [
      'outEquals("003,王五,3,98,91,95|002,李四,3,95,85,90|001,张三,3,95,77,88|004,赵六,3,91,79,86|006,孙八,2,76,67,71.5")'
    ],
    starterSql:
      'SELECT s.Sno, s.Sname, t.cnt, t.maxg, t.ming, t.avg\nFROM Student s JOIN (...) t ON ... WHERE t.avg > 70 ORDER BY t.avg DESC;\n',
    level: 5,
    solution:
      'SELECT s.Sno, s.Sname, t.cnt, t.maxg, t.ming, t.avg ' +
      'FROM Student s JOIN (' +
      'SELECT Sno, COUNT(*) AS cnt, MAX(Grade) AS maxg, MIN(Grade) AS ming, AVG(Grade) AS avg ' +
      'FROM Score GROUP BY Sno) t ON s.Sno = t.Sno ' +
      'WHERE t.avg > 70 ORDER BY t.avg DESC;'
  },
  {
    id: 'ex-unis-26-two-courses',
    dialect: 'tsql',
    title: '题库 26：同时选了「数据库」和「Java」的学生',
    brief:
      '"同时选了 A 和 B" 的标准解法：两个子查询取交集（IN + IN，或 INTERSECT）。' +
      '用 HAVING COUNT(DISTINCT Cname) = 2 是更优雅的等价写法。',
    task: '查询同时选修了“数据库”和“Java 程序设计”两门课程的学生学号、姓名。',
    seedSql: UNIS,
    checks: [
      'outEquals("001,张三|002,李四|003,王五|004,赵六")'
    ],
    starterSql:
      'SELECT s.Sno, s.Sname\nFROM Student s\nWHERE s.Sno IN (SELECT Sno FROM Score ... WHERE Cno = ...)\n  AND s.Sno IN (SELECT Sno FROM Score ... WHERE Cno = ...);\n',
    level: 5,
    solution:
      "SELECT s.Sno, s.Sname FROM Student s " +
      "WHERE s.Sno IN (SELECT Sno FROM Score WHERE Cno = '101') " +
      "AND s.Sno IN (SELECT Sno FROM Score WHERE Cno = '201') " +
      'ORDER BY s.Sno;'
  },
  {
    id: 'ex-unis-27-above-teacher',
    dialect: 'tsql',
    title: '题库 27：课程平均分高于该教师整体平均分的课程',
    brief:
      '自连接 + 相关子查询：对每门课程，把它的平均分与"该教师所有课的平均分"比。' +
      '只教一门课的教师，课程均分 = 整体均分（严格大于不成立），自然被过滤掉。',
    task:
      '查询所有课程中，平均分高于该课程授课老师所教全部课程平均分的课程，' +
      '输出：课程号、课程名、教师姓名、课程平均分、该教师授课整体平均分。',
    seedSql: UNIS,
    checks: [
      'outEquals("101,数据库,李强,94,89")'
    ],
    starterSql:
      'SELECT c.Cno, c.Cname, t.Tname, ca.avg, ta.avg\nFROM Course c JOIN Teacher t ON ...\nJOIN (课程均分) ca ON ...\nJOIN (教师整体均分) ta ON ... WHERE ...;\n',
    level: 5,
    solution:
      "SELECT c.Cno, c.Cname, t.Tname, ca.avg AS 课程平均分, ta.avg AS 教师整体平均分 " +
      'FROM Course c ' +
      'JOIN Teacher t ON c.Tno = t.Tno ' +
      'JOIN (SELECT Cno, AVG(Grade) AS avg FROM Score GROUP BY Cno) ca ON c.Cno = ca.Cno ' +
      'JOIN (SELECT Tno, AVG(Grade) AS avg FROM Score sc JOIN Course cc ON sc.Cno = cc.Cno GROUP BY Tno) ta ON t.Tno = ta.Tno ' +
      'WHERE ca.avg > ta.avg ORDER BY c.Cno;'
  },

  // ========== 医院系统题库（13 题）==========
  {
    id: 'ex-hos-01-patients',
    dialect: 'tsql',
    title: '医院 01：所有患者的编号、姓名、性别',
    brief: '基础投影 + 排序：`ORDER BY PtNo` 保证输出确定。',
    task: '查询所有患者的编号、姓名、性别，按编号升序。',
    seedSql: HOSP,
    checks: [
      'outEquals("1001,刘敏,女|1002,陈大壮,男|1003,王小雨,女|1004,李国强,男|1005,周婷婷,女|1006,吴芳,女")'
    ],
    starterSql: 'SELECT ...\nFROM Patient\nORDER BY ...;\n',
    level: 1,
    solution: 'SELECT PtNo, PtName, Gender FROM Patient ORDER BY PtNo;'
  },
  {
    id: 'ex-hos-02-male-patients',
    dialect: 'tsql',
    title: '医院 02：男患者的全部信息',
    brief: '`SELECT *` 取整行；WHERE 等值过滤文本列。',
    task: '查询所有男患者的全部信息，按编号升序。',
    seedSql: HOSP,
    checks: [
      'outEquals("1002,陈大壮,男,13800000002|1004,李国强,男,13800000004")'
    ],
    starterSql: 'SELECT * FROM Patient WHERE ... ORDER BY ...;\n',
    level: 1,
    solution: "SELECT * FROM Patient WHERE Gender = '男' ORDER BY PtNo;"
  },
  {
    id: 'ex-hos-03-titled-doctors',
    dialect: 'tsql',
    title: '医院 03：有职称的医生',
    brief: 'NULL 语义：`Title = ...` 取不出职称，必须用 `IS NOT NULL`。',
    task: '查询所有职称（Title）不为空的医生姓名和职称，按编号升序。',
    seedSql: HOSP,
    checks: [
      'outEquals("张伟明,主任医师|李芳,副主任医师|王刚,主治医师|陈静,主治医师|赵雪,副主任医师")'
    ],
    starterSql: 'SELECT ... FROM Doctor WHERE ... ORDER BY ...;\n',
    level: 1,
    solution: 'SELECT DrName, Title FROM Doctor WHERE Title IS NOT NULL ORDER BY DrNo;'
  },
  {
    id: 'ex-hos-04-high-fee',
    dialect: 'tsql',
    title: '医院 04：收费 ≥ 800 的就诊记录',
    brief: '数值比较 `>=`；结果排序让输出确定。',
    task: '查询收费大于等于 800 元的就诊记录（编号、金额），按金额降序。',
    seedSql: HOSP,
    checks: ['outEquals("V008,950|V002,800")'],
    starterSql: 'SELECT ... FROM Consultation WHERE ... ORDER BY ...;\n',
    level: 1,
    solution: 'SELECT VisitNo, Fee FROM Consultation WHERE Fee >= 800 ORDER BY Fee DESC;'
  },
  {
    id: 'ex-hos-05-doctor-avg',
    dialect: 'tsql',
    title: '医院 05：每位医生的平均收费',
    brief: '`GROUP BY` + `AVG`：按医生分组算平均。',
    task: '查询每位医生的平均收费（编号、平均分），按编号升序。',
    seedSql: HOSP,
    checks: [
      'outEquals("001,340|002,265|003,875|004,640|005,300")'
    ],
    starterSql: 'SELECT DrNo, ...\nFROM Consultation\nGROUP BY DrNo\nORDER BY DrNo;\n',
    level: 2,
    solution: 'SELECT DrNo, AVG(Fee) AS avg_fee FROM Consultation GROUP BY DrNo ORDER BY DrNo;'
  },
  {
    id: 'ex-hos-06-multi-order',
    dialect: 'tsql',
    title: '医院 06：按金额、编号排序就诊记录',
    brief: '多键排序：`ORDER BY a DESC, b ASC`。',
    task: '查询所有就诊记录（编号、金额），按金额降序；金额相同再按编号升序。',
    seedSql: HOSP,
    checks: [
      'outEquals("V008,950|V002,800|V007,640|V006,420|V005,380|V003,300|V001,260|V004,150")'
    ],
    starterSql: 'SELECT ... FROM Consultation ORDER BY ... DESC, ...;\n',
    level: 2,
    solution: 'SELECT VisitNo, Fee FROM Consultation ORDER BY Fee DESC, VisitNo;'
  },
  {
    id: 'ex-hos-07-count-patients',
    dialect: 'tsql',
    title: '医院 07：患者总数',
    brief: '`COUNT(*)` 数行。',
    task: '统计一共有多少名患者。',
    seedSql: HOSP,
    checks: ['rows("SELECT COUNT(*) FROM Patient", "6")'],
    starterSql: 'SELECT ... FROM Patient;\n',
    level: 2,
    solution: 'SELECT COUNT(*) AS 患者总数 FROM Patient;'
  },
  {
    id: 'ex-hos-08-like-phone',
    dialect: 'tsql',
    title: '医院 08：手机号以 138 开头的患者',
    brief: '`LIKE \'138%\'`：`%` 匹配任意后缀；NULL 电话自然被排除。',
    task: '查询手机号以 138 开头的患者编号，按编号升序。',
    seedSql: HOSP,
    checks: ['outEquals("1001|1002|1003|1004|1006")'],
    starterSql: 'SELECT ... FROM Patient WHERE ... ORDER BY ...;\n',
    level: 2,
    solution: "SELECT PtNo FROM Patient WHERE Phone LIKE '138%' ORDER BY PtNo;"
  },
  {
    id: 'ex-hos-09-null-phone',
    dialect: 'tsql',
    title: '医院 09：没有登记电话的患者',
    brief: 'NULL 判断只能用 `IS NULL`；`Phone = NULL` 永远不成立。',
    task: '查询电话为空（NULL）的患者编号。',
    seedSql: HOSP,
    checks: ['outEquals("1005")'],
    starterSql: 'SELECT ... FROM Patient WHERE Phone ...;\n',
    level: 2,
    solution: 'SELECT PtNo FROM Patient WHERE Phone IS NULL;'
  },
  {
    id: 'ex-hos-10-inner-dept-doctors',
    dialect: 'tsql',
    title: '医院 10：内科的医生（两表连接）',
    brief: 'INNER JOIN：医生挂在科室表上，按 `DeptNo` 连接。',
    task: '查询"内科"的医生姓名，按编号升序。',
    seedSql: HOSP,
    checks: ['outEquals("张伟明|李芳")'],
    starterSql: 'SELECT t.DrName\nFROM Doctor t JOIN Department d ON ...\nWHERE ... ORDER BY ...;\n',
    level: 3,
    solution:
      "SELECT t.DrName FROM Doctor t JOIN Department d ON t.DeptNo = d.DeptNo WHERE d.DeptName = '内科' ORDER BY t.DrNo;"
  },
  {
    id: 'ex-hos-11-visit-3join',
    dialect: 'tsql',
    title: '医院 11：患者 × 医生 × 收费（三表连接）',
    brief: '三表连接：Consultation → Patient、→ Doctor，两个 ON 条件缺一不可。',
    task: '查询每次就诊的患者姓名、医生姓名、收费，按就诊编号升序。',
    seedSql: HOSP,
    checks: [
      'outEquals("刘敏,张伟明,260|陈大壮,王刚,800|王小雨,赵雪,300|李国强,李芳,150|刘敏,李芳,380|周婷婷,张伟明,420|陈大壮,陈静,640|王小雨,王刚,950")'
    ],
    starterSql: 'SELECT p.PtName, d.DrName, c.Fee\nFROM Consultation c JOIN Patient p ON ... JOIN Doctor d ON ...\nORDER BY c.VisitNo;\n',
    level: 3,
    solution:
      'SELECT p.PtName, d.DrName, c.Fee FROM Consultation c ' +
      'JOIN Patient p ON c.PtNo = p.PtNo JOIN Doctor d ON c.DrNo = d.DrNo ORDER BY c.VisitNo;'
  },
  {
    id: 'ex-hos-12-patient-count',
    dialect: 'tsql',
    title: '医院 12：每位患者的就诊次数（LEFT JOIN）',
    brief: 'LEFT JOIN 左表全保留：没就诊的患者（1006）也出现，次数显示 0。',
    task: '统计每位患者的就诊次数，患者全部列出，按编号升序。',
    seedSql: HOSP,
    checks: [
      'outEquals("刘敏,2|陈大壮,2|王小雨,2|李国强,1|周婷婷,1|吴芳,0")'
    ],
    starterSql: 'SELECT p.PtName, COUNT(...)\nFROM Patient p LEFT JOIN Consultation c ON ... GROUP BY ... ORDER BY p.PtNo;\n',
    level: 4,
    solution:
      'SELECT p.PtName, COUNT(c.VisitNo) AS cnt ' +
      'FROM Patient p LEFT JOIN Consultation c ON p.PtNo = c.PtNo ' +
      'GROUP BY p.PtNo ORDER BY p.PtNo;'
  },
  {
    id: 'ex-hos-13-patient-stats',
    dialect: 'tsql',
    title: '医院 13：患者就诊统计（次数/总额/均费，总额>500）',
    brief: '嵌套 + 过滤 + 排序：子查询按患者聚合，外层过滤总额 > 500，按总额降序。',
    task:
      '查询每位患者的就诊次数、收费总额、平均收费；只统计总额大于 500 的患者，按总额降序。',
    seedSql: HOSP,
    checks: [
      'outEquals("陈大壮,2,1440,720|王小雨,2,1250,625|刘敏,2,640,320")'
    ],
    starterSql:
      'SELECT p.PtName, t.cnt, t.total, t.avg\nFROM Patient p JOIN (...) t ON ... WHERE t.total > 500 ORDER BY t.total DESC;\n',
    level: 5,
    solution:
      'SELECT p.PtName, t.cnt, t.total, t.avg ' +
      'FROM Patient p JOIN (' +
      'SELECT PtNo, COUNT(*) AS cnt, SUM(Fee) AS total, AVG(Fee) AS avg FROM Consultation GROUP BY PtNo) t ON p.PtNo = t.PtNo ' +
      'WHERE t.total > 500 ORDER BY t.total DESC;'
  },

  // ========== 公司 OA 系统题库（13 题）==========
  {
    id: 'ex-oa-01-employees',
    dialect: 'tsql',
    title: 'OA 01：所有员工的编号、姓名、部门',
    brief: '基础多表投影：员工连部门表取部门名。',
    task: '查询所有员工的编号、姓名、部门名称，按编号升序。',
    seedSql: OA,
    checks: [
      'outEquals("E001,高翔,研发部|E002,林小梅,研发部|E003,郑凯,研发部|E004,何静,市场部|E005,马跃,市场部|E006,秦岚,行政部|E007,邓超群,行政部|E008,王磊,研发部")'
    ],
    starterSql: 'SELECT ...\nFROM Employee e JOIN Department d ON ...\nORDER BY e.EmpNo;\n',
    level: 1,
    solution:
      'SELECT e.EmpNo, e.EmpName, d.DeptName FROM Employee e ' +
      'JOIN Department d ON e.DeptNo = d.DeptNo ORDER BY e.EmpNo;'
  },
  {
    id: 'ex-oa-02-female-all',
    dialect: 'tsql',
    title: 'OA 02：女员工的全部信息',
    brief: '`SELECT *` 取整行；WHERE 等值过滤。',
    task: '查询所有女员工的全部信息，按编号升序。',
    seedSql: OA,
    checks: [
      'outEquals("E002,林小梅,女,D01,2023-06-15|E004,何静,女,D02,2022-09-01|E006,秦岚,女,D03,2021-11-11")'
    ],
    starterSql: 'SELECT * FROM Employee WHERE ... ORDER BY ...;\n',
    level: 1,
    solution: "SELECT * FROM Employee WHERE Gender = '女' ORDER BY EmpNo;"
  },
  {
    id: 'ex-oa-03-rd-projects',
    dialect: 'tsql',
    title: 'OA 03：研发部的所有项目',
    brief: '按部门号筛选项目表；`ORDER BY ProjNo` 保证确定输出。',
    task: '查询研发部（D01）的所有项目名称与预算，按项目编号升序。',
    seedSql: OA,
    checks: ['outEquals("CRM 系统,500000|数据中台,800000")'],
    starterSql: 'SELECT ... FROM Project WHERE ... ORDER BY ...;\n',
    level: 1,
    solution: "SELECT ProjName, Budget FROM Project WHERE DeptNo = 'D01' ORDER BY ProjNo;"
  },
  {
    id: 'ex-oa-04-approved-3d',
    dialect: 'tsql',
    title: 'OA 04：已批准且 ≥3 天的请假',
    brief: '两个条件 `AND`：状态 + 天数；`AND` 让条件叠加。',
    task: '查询已批准（approved）且天数 ≥3 的请假单（单号、员工号、天数），按单号升序。',
    seedSql: OA,
    checks: ['outEquals("A001,E001,5|A002,E002,3|A006,E006,7|A008,E004,3|A009,E007,3")'],
    starterSql: 'SELECT ... FROM Leave WHERE ... AND ... ORDER BY ...;\n',
    level: 2,
    solution: "SELECT ApplyNo, EmpNo, Days FROM Leave WHERE Status = 'approved' AND Days >= 3 ORDER BY ApplyNo;"
  },
  {
    id: 'ex-oa-05-days-by-type',
    dialect: 'tsql',
    title: 'OA 05：各请假类型已批准天数合计',
    brief: '`GROUP BY` + `SUM`；只统计已批准（rejected/pending 不算）。',
    task: '统计每种请假类型已批准的天数合计（类型、合计），按类型升序。',
    seedSql: OA,
    checks: ['outEquals("annual,18|personal,5|sick,1")'],
    starterSql: 'SELECT Type, ...\nFROM Leave WHERE ...\nGROUP BY Type\nORDER BY Type;\n',
    level: 2,
    solution: "SELECT Type, SUM(Days) AS total FROM Leave WHERE Status = 'approved' GROUP BY Type ORDER BY Type;"
  },
  {
    id: 'ex-oa-06-dept-headcount',
    dialect: 'tsql',
    title: 'OA 06：各部门人数（LEFT JOIN）',
    brief: 'LEFT JOIN 部门表全保留：某部门无人时也出现，人数 0。',
    task: '统计每个部门的员工人数（部门名、人数），按部门号升序。',
    seedSql: OA,
    checks: ['outEquals("研发部,4|市场部,2|行政部,2")'],
    starterSql: 'SELECT d.DeptName, COUNT(...)\nFROM Department d LEFT JOIN Employee e ON ...\nGROUP BY ... ORDER BY d.DeptNo;\n',
    level: 2,
    solution:
      'SELECT d.DeptName, COUNT(e.EmpNo) AS cnt FROM Department d ' +
      'LEFT JOIN Employee e ON d.DeptNo = e.DeptNo GROUP BY d.DeptNo ORDER BY d.DeptNo;'
  },
  {
    id: 'ex-oa-07-hired-2024',
    dialect: 'tsql',
    title: 'OA 07：2024 年及以后入职的员工',
    brief: '日期按文本比较：`HireDate >= \'2024-01-01\'`（ISO 格式可直接比大小）。',
    task: '查询 2024-01-01 及以后入职的员工编号、姓名，按入职日期升序。',
    seedSql: OA,
    checks: ['outEquals("E003,郑凯|E005,马跃|E007,邓超群|E008,王磊")'],
    starterSql: 'SELECT ... FROM Employee WHERE ... ORDER BY ...;\n',
    level: 2,
    solution: "SELECT EmpNo, EmpName FROM Employee WHERE HireDate >= '2024-01-01' ORDER BY HireDate;"
  },
  {
    id: 'ex-oa-08-like-wang',
    dialect: 'tsql',
    title: 'OA 08：姓「王」的员工（模糊查询）',
    brief: '`LIKE \'王%\'`：姓名第一个字是「王」。',
    task: '查询姓"王"的员工编号，按编号升序。',
    seedSql: OA,
    checks: ['outEquals("E008")'],
    starterSql: 'SELECT ... FROM Employee WHERE ... ORDER BY ...;\n',
    level: 2,
    solution: "SELECT EmpNo FROM Employee WHERE EmpName LIKE '王%' ORDER BY EmpNo;"
  },
  {
    id: 'ex-oa-09-emp-approved-days',
    dialect: 'tsql',
    title: 'OA 09：员工已批准请假天数（多表聚合）',
    brief: '三表：Leave → Employee → Department；`GROUP BY` 按员工聚合已批准天数。',
    task: '查询每位已批准请假员工的姓名、部门、已批准天数合计，按编号升序。',
    seedSql: OA,
    checks: [
      'outEquals("高翔,研发部,5|林小梅,研发部,3|何静,市场部,5|马跃,市场部,1|秦岚,行政部,7|邓超群,行政部,3")'
    ],
    starterSql:
      'SELECT e.EmpName, d.DeptName, SUM(...)\nFROM Leave l JOIN Employee e ON ... JOIN Department d ON ...\nWHERE ... GROUP BY ... ORDER BY e.EmpNo;\n',
    level: 3,
    solution:
      'SELECT e.EmpName, d.DeptName, SUM(l.Days) AS total ' +
      'FROM Leave l JOIN Employee e ON l.EmpNo = e.EmpNo JOIN Department d ON e.DeptNo = d.DeptNo ' +
      "WHERE l.Status = 'approved' GROUP BY e.EmpNo, e.EmpName, d.DeptName ORDER BY e.EmpNo;"
  },
  {
    id: 'ex-oa-10-rd-budget',
    dialect: 'tsql',
    title: 'OA 10：研发部项目预算合计',
    brief: '`SUM` 聚合 + WHERE 过滤。',
    task: '统计研发部（D01）所有项目的预算合计。',
    seedSql: OA,
    checks: ['rows("SELECT SUM(Budget) FROM Project WHERE DeptNo = \'D01\'", "1300000")'],
    starterSql: 'SELECT ...\nFROM Project\nWHERE ...;\n',
    level: 3,
    solution: "SELECT SUM(Budget) AS total FROM Project WHERE DeptNo = 'D01';"
  },
  {
    id: 'ex-oa-11-insert-employee',
    dialect: 'tsql',
    title: 'OA 11：DML——新增员工 E009',
    brief: 'INSERT 指定列 + VALUES。列顺序要与值一一对应。',
    task: '插入一名新员工：编号 E009，姓名 刘敏敏，性别 女，部门 D01，入职日期 2026-06-01。',
    seedSql: OA,
    checks: [
      "rows(\"SELECT COUNT(*) FROM Employee WHERE EmpNo = 'E009' AND EmpName = '刘敏敏' AND Gender = '女' AND DeptNo = 'D01' AND HireDate = '2026-06-01'\", \"1\")"
    ],
    starterSql: 'INSERT INTO Employee (...) VALUES (...);\n',
    level: 4,
    solution:
      "INSERT INTO Employee (EmpNo, EmpName, Gender, DeptNo, HireDate) VALUES ('E009', '刘敏敏', '女', 'D01', '2026-06-01');"
  },
  {
    id: 'ex-oa-12-delete-employee',
    dialect: 'tsql',
    title: 'OA 12：DML——删除员工 E005（注意外键）',
    brief:
      '外键约束：Leave.EmpNo → Employee.EmpNo。E005 还有请假单，直接删会被拒——' +
      '**先删引用方 Leave，再删 Employee**。',
    task: '删除员工 E005 及其全部请假记录。若直接删除失败，先删他的请假单再删员工。',
    seedSql: OA,
    checks: [
      "rows(\"SELECT COUNT(*) FROM Employee WHERE EmpNo = 'E005'\", \"0\")",
      "rows(\"SELECT COUNT(*) FROM Leave WHERE EmpNo = 'E005'\", \"0\")"
    ],
    starterSql: 'DELETE FROM Leave WHERE ...;\nDELETE FROM Employee WHERE ...;\n',
    level: 4,
    solution:
      "DELETE FROM Leave WHERE EmpNo = 'E005';\nDELETE FROM Employee WHERE EmpNo = 'E005';"
  },
  {
    id: 'ex-oa-13-top-budget-dept',
    dialect: 'tsql',
    title: 'OA 13：项目预算合计最高的部门',
    brief: '聚合 + 排序取第一：外层再套一层，`ORDER BY ... DESC` + 限行（`LIMIT 1`）。',
    task: '查询项目预算合计最高的部门名称及其合计金额。',
    seedSql: OA,
    checks: ['outEquals("研发部,1300000")'],
    starterSql:
      'SELECT d.DeptName, ...\nFROM Department d LEFT JOIN Project p ON ...\nGROUP BY ... ORDER BY ... DESC LIMIT 1;\n',
    level: 5,
    solution:
      'SELECT d.DeptName, COALESCE(SUM(p.Budget), 0) AS total ' +
      'FROM Department d LEFT JOIN Project p ON d.DeptNo = p.DeptNo ' +
      'GROUP BY d.DeptNo ORDER BY total DESC LIMIT 1;'
  },

  // ========== 银行系统题库（13 题）==========
  {
    id: 'ex-bank-01-accounts',
    dialect: 'tsql',
    title: '银行 01：所有账户的编号、户名、支行',
    brief: '基础投影 + 排序：`ORDER BY AcctNo`。',
    task: '查询所有账户的编号、户名、所属支行编号，按编号升序。',
    seedSql: BANK,
    checks: [
      'outEquals("A1001,王建国,B01|A1002,李思远,B01|A1003,张慧敏,B02|A1004,陈志强,B02|A1005,赵一楠,B01|A1006,孙丽娜,B02")'
    ],
    starterSql: 'SELECT ...\nFROM Account\nORDER BY ...;\n',
    level: 1,
    solution: 'SELECT AcctNo, AcctName, BrNo FROM Account ORDER BY AcctNo;'
  },
  {
    id: 'ex-bank-02-chaoyang',
    dialect: 'tsql',
    title: '银行 02：朝阳支行的全部账户',
    brief: '`SELECT *` + WHERE 等值过滤支行编号。',
    task: '查询朝阳支行（B01）的全部账户信息，按编号升序。',
    seedSql: BANK,
    checks: [
      'outEquals("A1001,王建国,B01,52000|A1002,李思远,B01,8800|A1005,赵一楠,B01,4700")'
    ],
    starterSql: 'SELECT * FROM Account WHERE ... ORDER BY ...;\n',
    level: 1,
    solution: "SELECT * FROM Account WHERE BrNo = 'B01' ORDER BY AcctNo;"
  },
  {
    id: 'ex-bank-03-sum-by-type',
    dialect: 'tsql',
    title: '银行 03：存/取总金额',
    brief: '`GROUP BY TxnType` + `SUM`：in=存入、out=取出。',
    task: '统计每种交易类型（in/out）的金额合计（类型、合计），按类型升序。',
    seedSql: BANK,
    checks: ['outEquals("in,41980.5|out,11680.5")'],
    starterSql: 'SELECT TxnType, ...\nFROM Txn\nGROUP BY TxnType\nORDER BY TxnType;\n',
    level: 1,
    solution: 'SELECT TxnType, SUM(Amount) AS total FROM Txn GROUP BY TxnType ORDER BY TxnType;'
  },
  {
    id: 'ex-bank-04-big-txn',
    dialect: 'tsql',
    title: '银行 04：金额 ≥ 5000 的交易',
    brief: '数值比较 `>=`；按金额降序。',
    task: '查询金额大于等于 5000 的交易（编号、金额），按金额降序。',
    seedSql: BANK,
    checks: ['outEquals("T08,25000|T02,12000|T05,6000")'],
    starterSql: 'SELECT ... FROM Txn WHERE ... ORDER BY ...;\n',
    level: 2,
    solution: 'SELECT TxnNo, Amount FROM Txn WHERE Amount >= 5000 ORDER BY Amount DESC;'
  },
  {
    id: 'ex-bank-05-balance-by-branch',
    dialect: 'tsql',
    title: '银行 05：各支行账户余额合计',
    brief: '`GROUP BY BrNo` + `SUM(Balance)`。',
    task: '统计每个支行的账户余额合计（支行、合计），按支行升序。',
    seedSql: BANK,
    checks: ['outEquals("B01,65500|B02,161300.5")'],
    starterSql: 'SELECT BrNo, ...\nFROM Account\nGROUP BY BrNo\nORDER BY BrNo;\n',
    level: 2,
    solution: 'SELECT BrNo, SUM(Balance) AS total FROM Account GROUP BY BrNo ORDER BY BrNo;'
  },
  {
    id: 'ex-bank-06-date-order',
    dialect: 'tsql',
    title: '银行 06：按交易日期排序',
    brief: '日期按文本比较排序；多键 `ORDER BY a, b`。',
    task: '查询所有交易（编号、日期），按日期升序；同日按编号升序。',
    seedSql: BANK,
    checks: [
      'outEquals("T02,2026-02-03|T05,2026-02-08|T07,2026-02-09|T01,2026-02-10|T03,2026-02-11|T04,2026-02-14|T06,2026-02-15|T08,2026-02-22")'
    ],
    starterSql: 'SELECT ... FROM Txn ORDER BY ... ;\n',
    level: 2,
    solution: 'SELECT TxnNo, TxnDate FROM Txn ORDER BY TxnDate, TxnNo;'
  },
  {
    id: 'ex-bank-07-count-accounts',
    dialect: 'tsql',
    title: '银行 07：账户总数',
    brief: '`COUNT(*)` 数行。',
    task: '统计一共有多少个账户。',
    seedSql: BANK,
    checks: ['rows("SELECT COUNT(*) FROM Account", "6")'],
    starterSql: 'SELECT ... FROM Account;\n',
    level: 2,
    solution: 'SELECT COUNT(*) AS 账户总数 FROM Account;'
  },
  {
    id: 'ex-bank-08-a1001-out',
    dialect: 'tsql',
    title: '银行 08：账户 A1001 的所有取款',
    brief: '两个条件：账号 + 交易类型 `out`。',
    task: '查询账户 A1001 的所有取款（out）交易编号与金额，按编号升序。',
    seedSql: BANK,
    checks: ['outEquals("T01,3200")'],
    starterSql: 'SELECT ... FROM Txn WHERE ... AND ... ORDER BY ...;\n',
    level: 2,
    solution: "SELECT TxnNo, Amount FROM Txn WHERE AcctNo = 'A1001' AND TxnType = 'out' ORDER BY TxnNo;"
  },
  {
    id: 'ex-bank-09-acct-branch-name',
    dialect: 'tsql',
    title: '银行 09：账户 × 支行（连接取名）',
    brief: 'INNER JOIN：Account.BrNo → Branch.BrNo 取支行名。',
    task: '查询每个账户的户名、支行名称、余额，按账户编号升序。',
    seedSql: BANK,
    checks: [
      'outEquals("王建国,朝阳支行,52000|李思远,朝阳支行,8800|张慧敏,天河支行,156000|陈志强,天河支行,2300.5|赵一楠,朝阳支行,4700|孙丽娜,天河支行,3000")'
    ],
    starterSql: 'SELECT a.AcctName, b.BrName, a.Balance\nFROM Account a JOIN Branch b ON ... ORDER BY ...;\n',
    level: 3,
    solution:
      'SELECT a.AcctName, b.BrName, a.Balance FROM Account a ' +
      'JOIN Branch b ON a.BrNo = b.BrNo ORDER BY a.AcctNo;'
  },
  {
    id: 'ex-bank-10-acct-txn-sum',
    dialect: 'tsql',
    title: '银行 10：各账户交易金额合计',
    brief: '`GROUP BY AcctNo` + `SUM(Amount)`（进+出全部算进去）。',
    task: '统计每个账户的交易金额合计（账号、合计），按账号升序。',
    seedSql: BANK,
    checks: [
      'outEquals("A1001,15200|A1002,5500|A1003,6000|A1004,1961|A1005,25000")'
    ],
    starterSql: 'SELECT AcctNo, ...\nFROM Txn\nGROUP BY AcctNo\nORDER BY AcctNo;\n',
    level: 3,
    solution: 'SELECT AcctNo, SUM(Amount) AS total FROM Txn GROUP BY AcctNo ORDER BY AcctNo;'
  },
  {
    id: 'ex-bank-11-net-by-account',
    dialect: 'tsql',
    title: '银行 11：各账户净额（进 - 出，LEFT JOIN）',
    brief: '条件聚合 + LEFT JOIN：`SUM(CASE WHEN in THEN + ELSE - END)`；无交易账户兜 0。',
    task: '计算每个账户的净额（存入减取出，无交易按 0），列出所有账户，按编号升序。',
    seedSql: BANK,
    checks: [
      'outEquals("A1001,8800|A1002,2500|A1003,-6000|A1004,0|A1005,25000|A1006,0")'
    ],
    starterSql:
      'SELECT a.AcctNo, COALESCE(SUM(CASE WHEN t.TxnType = \'in\' THEN t.Amount ELSE -t.Amount END), 0)\nFROM Account a LEFT JOIN Txn t ON ... GROUP BY ... ORDER BY ...;\n',
    level: 4,
    solution:
      "SELECT a.AcctNo, COALESCE(SUM(CASE WHEN t.TxnType = 'in' THEN t.Amount ELSE -t.Amount END), 0) AS net " +
      'FROM Account a LEFT JOIN Txn t ON a.AcctNo = t.AcctNo GROUP BY a.AcctNo ORDER BY a.AcctNo;'
  },
  {
    id: 'ex-bank-12-top3-deposits',
    dialect: 'tsql',
    title: '银行 12：金额最大的 3 笔存款（TOP）',
    brief: 'T-SQL 的 `TOP`：取前 N 行（沙箱自动转译成 `LIMIT`，真实 SQL Server 用 `TOP`）。',
    task: '用 T-SQL 的 TOP 写出：金额最大的 3 笔存款（in）交易的编号与金额，按金额降序。',
    seedSql: BANK,
    checks: ['outEquals("T08,25000|T02,12000|T04,4000")'],
    starterSql: 'SELECT TOP 3 ... FROM Txn WHERE ... ORDER BY ... DESC;\n',
    level: 4,
    solution: "SELECT TOP 3 TxnNo, Amount FROM Txn WHERE TxnType = 'in' ORDER BY Amount DESC;"
  },
  {
    id: 'ex-bank-13-profitable-branch',
    dialect: 'tsql',
    title: '银行 13：净流入为正（进 > 出）的支行',
    brief: '嵌套 + 条件聚合 + 过滤：先算各支行净额，再取净额 > 0 的支行。',
    task: '查询交易净流入为正（存入总额大于取出总额）的支行编号及其净额。',
    seedSql: BANK,
    checks: ['outEquals("B01,36300")'],
    starterSql:
      'SELECT BrNo, net\nFROM (SELECT BrNo, SUM(...) AS net FROM ... GROUP BY BrNo)\nWHERE net > 0;\n',
    level: 5,
    solution:
      'SELECT BrNo, net FROM (' +
      "SELECT a.BrNo, COALESCE(SUM(CASE WHEN t.TxnType = 'in' THEN t.Amount ELSE -t.Amount END), 0) AS net " +
      'FROM Account a LEFT JOIN Txn t ON a.AcctNo = t.AcctNo GROUP BY a.BrNo) ' +
      'WHERE net > 0 ORDER BY BrNo;'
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
    title: '第 5 课 · 连接真实数据库（动手）',
    dialect: 'tsql',
    content:
      '学够了，去连真库：\n\n' +
      '1. 打开「连接数据库」页签\n' +
      '2. 选类型（SQL Server / Oracle），填服务器、端口、库名、账号密码\n' +
      '3. 点"测试连接"，成功后可浏览数据库里的表与对象\n' +
      '4. 在查询编辑器跑你写过的 SELECT，和沙箱结果对照\n\n' +
      '**没有数据库？** 沙箱里学的语句（除方言特有函数）都能粘到真库验证。' +
      'SQL Server 可用 [LocalDB](https://learn.microsoft.com/sql/database-engine/configure-windows/sql-server-express-localdb) 免费体验。',
    exerciseIds: []
  },
  {
    id: 'l6',
    title: '第 6 课 · SQL Server 教务系统题库（27 题）',
    dialect: 'tsql',
    content:
      '一套完整的"教务系统"实战题：Department / Teacher / Student / Course / Score 五张表，' +
      '覆盖从基础查询到多表嵌套的全部高频考点，按难度分五档：\n\n' +
      '- **基础（01–04）**：多列投影、`SELECT *`、`IS NOT NULL`、DISTINCT\n' +
      '- **中档（05–10）**：比较过滤、多键排序、COUNT、GROUP BY 平均分、LIKE 模糊查询、缺考 `IS NULL`\n' +
      '- **内连接（11–15）**：两表 / 三表 INNER JOIN，按课程名、学号筛选\n' +
      '- **难题（16–20）**：LEFT JOIN、NOT IN、HAVING COUNT、四表连接链\n' +
      '- **附加 + 压轴（21–27）**：DDL 建表（主键/CHECK/DEFAULT）+ DML 增删改（外键影响）+ 嵌套聚合统计 + 双课程交集 + "课程均分高于教师整体均分"\n\n' +
      '做完这套，接着练医院、OA、银行三套实战题库。',
    exerciseIds: [
      'ex-unis-01-students',
      'ex-unis-02-female-all',
      'ex-unis-03-prof-teachers',
      'ex-unis-04-course-names',
      'ex-unis-05-grade90',
      'ex-unis-06-order-by',
      'ex-unis-07-count',
      'ex-unis-08-course-avg',
      'ex-unis-09-like-zhang',
      'ex-unis-10-absent',
      'ex-unis-11-cs-teachers',
      'ex-unis-12-join-score',
      'ex-unis-13-course-teacher',
      'ex-unis-14-student-001',
      'ex-unis-15-db-students',
      'ex-unis-16-left-join',
      'ex-unis-17-top-course',
      'ex-unis-18-no-course',
      'ex-unis-19-two-courses',
      'ex-unis-20-li-grades',
      'ex-unis-21-create-student',
      'ex-unis-22-insert-student',
      'ex-unis-23-update-student',
      'ex-unis-24-delete-student',
      'ex-unis-25-per-student',
      'ex-unis-26-two-courses',
      'ex-unis-27-above-teacher'
    ]
  },
  {
    id: 'l7',
    title: '第 7 课 · 医院系统题库（13 题）',
    dialect: 'tsql',
    content:
      '一套"医院系统"实战题：Department / Doctor / Patient / Consultation 四张表，' +
      '覆盖基础查询、聚合、LEFT JOIN 计数与嵌套统计：\n\n' +
      '- **基础（01–04）**：投影排序、`SELECT *`、`IS NOT NULL`、`>=` 过滤\n' +
      '- **聚合（05–09）**：AVG 分组、多键排序、COUNT、LIKE、`IS NULL`\n' +
      '- **连接（10–11）**：两表 / 三表 INNER JOIN\n' +
      '- **压轴（12–13）**：LEFT JOIN 就诊次数 + 患者嵌套统计（总额过滤）\n\n' +
      '做完这套，接着练 OA 与银行题库。',
    exerciseIds: [
      'ex-hos-01-patients',
      'ex-hos-02-male-patients',
      'ex-hos-03-titled-doctors',
      'ex-hos-04-high-fee',
      'ex-hos-05-doctor-avg',
      'ex-hos-06-multi-order',
      'ex-hos-07-count-patients',
      'ex-hos-08-like-phone',
      'ex-hos-09-null-phone',
      'ex-hos-10-inner-dept-doctors',
      'ex-hos-11-visit-3join',
      'ex-hos-12-patient-count',
      'ex-hos-13-patient-stats'
    ]
  },
  {
    id: 'l8',
    title: '第 8 课 · 公司 OA 系统题库（13 题）',
    dialect: 'tsql',
    content:
      '一套"公司 OA 系统"实战题：Department / Employee / Project / Leave 四张表，' +
      '覆盖多表投影、状态过滤、分组聚合与 DML：\n\n' +
      '- **基础（01–03）**：员工×部门投影、`SELECT *`、按部门筛选项目\n' +
      '- **过滤 + 聚合（04–08）**：`AND` 组合条件、按类型 SUM、LEFT JOIN 部门人数、日期比较、LIKE\n' +
      '- **多表聚合（09–10）**：员工已批准请假天数（三表）、部门预算合计\n' +
      '- **DML + 压轴（11–13）**：INSERT 新员工、DELETE 员工（外键顺序）+ 预算最高部门\n\n' +
      '做完这套，接着练银行题库。',
    exerciseIds: [
      'ex-oa-01-employees',
      'ex-oa-02-female-all',
      'ex-oa-03-rd-projects',
      'ex-oa-04-approved-3d',
      'ex-oa-05-days-by-type',
      'ex-oa-06-dept-headcount',
      'ex-oa-07-hired-2024',
      'ex-oa-08-like-wang',
      'ex-oa-09-emp-approved-days',
      'ex-oa-10-rd-budget',
      'ex-oa-11-insert-employee',
      'ex-oa-12-delete-employee',
      'ex-oa-13-top-budget-dept'
    ]
  },
  {
    id: 'l9',
    title: '第 9 课 · 银行系统题库（13 题）',
    dialect: 'tsql',
    content:
      '一套"银行系统"实战题：Branch / Account / Txn 三张表，' +
      '覆盖基础查询、聚合、条件聚合（CASE WHEN）与 T-SQL 的 TOP：\n\n' +
      '- **基础（01–03）**：账户投影、按支行过滤、按交易类型 SUM\n' +
      '- **过滤 + 聚合（04–08）**：`>=` 过滤、按支行余额合计、日期排序、COUNT、双条件\n' +
      '- **连接 + 分组（09–10）**：账户×支行名、各账户交易合计\n' +
      '- **压轴（11–13）**：LEFT JOIN 净额（CASE WHEN 进−出）、TOP 3 存款 + 净流入为正的支行\n\n' +
      '这是最后一套实战题库。全部做完，去「连接数据库」用真实 SQL Server 验证。',
    exerciseIds: [
      'ex-bank-01-accounts',
      'ex-bank-02-chaoyang',
      'ex-bank-03-sum-by-type',
      'ex-bank-04-big-txn',
      'ex-bank-05-balance-by-branch',
      'ex-bank-06-date-order',
      'ex-bank-07-count-accounts',
      'ex-bank-08-a1001-out',
      'ex-bank-09-acct-branch-name',
      'ex-bank-10-acct-txn-sum',
      'ex-bank-11-net-by-account',
      'ex-bank-12-top3-deposits',
      'ex-bank-13-profitable-branch'
    ]
  }
];
