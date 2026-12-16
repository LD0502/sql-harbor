# SQL Server 教务系统题库（27 题 + 解答）

> 本题库已加入 SQL Harbor 学习路径「第 7 课 · SQL Server 教务系统题库」，
> 沙箱练习的判题引擎与参考答案见 `src/shared/exercises.ts`（`ex-unis-01` ~ `ex-unis-27`），
> 题号与本文档一一对应。本文档给出**真实 SQL Server（T-SQL）**的建库建表脚本、
> 题目与解答，可直接粘到 SSMS 验证。

## 1. 表结构（SQL Server DDL）

```sql
CREATE TABLE Department (
  DeptNo   CHAR(10)      PRIMARY KEY,
  DeptName VARCHAR(30)   NOT NULL,
  Location VARCHAR(50)
);
INSERT INTO Department VALUES
  ('1', '计算机系', 'C 楼'),
  ('2', '数学系', 'A 楼'),
  ('3', '物理系', 'B 楼');

CREATE TABLE Teacher (
  Tno    CHAR(10)     PRIMARY KEY,
  Tname  VARCHAR(30)  NOT NULL,
  Prof   VARCHAR(30),                -- 可空：刘洋无职称
  DeptNo CHAR(10),
  FOREIGN KEY (DeptNo) REFERENCES Department(DeptNo)
);
INSERT INTO Teacher VALUES
  ('01', '张三丰', 'Professor', '2'),
  ('02', '李强',   'AssociateProfessor', '1'),
  ('03', '王芳',   'Lecturer', '3'),
  ('04', '赵磊',   'Lecturer', '1'),
  ('05', '刘洋',   NULL, NULL);

CREATE TABLE Student (
  Sno     CHAR(10)     PRIMARY KEY,
  Sname   VARCHAR(30)  NOT NULL,
  Ssex    CHAR(2)      CHECK (Ssex IN ('男','女')),
  Sclass  CHAR(6)      NOT NULL,
  Nation  VARCHAR(30)  NOT NULL DEFAULT '汉族'
);
INSERT INTO Student VALUES
  ('001', '张三', '男', '202601', '汉族'),
  ('002', '李四', '女', '202602', '汉族'),
  ('003', '王五', '男', '202601', '汉族'),
  ('004', '赵六', '女', '202602', '汉族'),
  ('005', '钱七', '男', '202603', '汉族'),
  ('006', '孙八', '女', '202603', '汉族'),
  ('007', '周九', '男', '202603', '汉族');

CREATE TABLE Course (
  Cno   CHAR(10)     PRIMARY KEY,
  Cname VARCHAR(30)  NOT NULL,
  Tno   CHAR(10),
  FOREIGN KEY (Tno)  REFERENCES Teacher(Tno)
);
INSERT INTO Course VALUES
  ('101', '数据库', '02'),
  ('201', 'Java 程序设计', '02'),
  ('301', '线性代数', '01'),
  ('401', '操作系统', '03');

CREATE TABLE Score (
  Sno   CHAR(10)  NOT NULL,
  Cno   CHAR(10)  NOT NULL,
  Grade DECIMAL(5,1),              -- 可空：缺考为 NULL
  PRIMARY KEY (Sno, Cno),
  FOREIGN KEY (Sno) REFERENCES Student(Sno),
  FOREIGN KEY (Cno) REFERENCES Course(Cno)
);
INSERT INTO Score VALUES
  ('001','101',92), ('001','201',95), ('001','401',77),
  ('002','101',95), ('002','201',90), ('002','301',85),
  ('003','101',98), ('003','201',96), ('003','301',91),
  ('004','101',91), ('004','201',88), ('004','401',79),
  ('005','201',56), ('005','301',NULL), ('005','401',80),
  ('006','301',67), ('006','401',76);
```

**数据埋点（解题时会用到）**

| 埋点 | 位置 | 考点 |
| --- | --- | --- |
| 007 号未选课 | Student 有、Score 无 | LEFT JOIN / NOT IN |
| 005 号 301 缺考 | Score.Grade = NULL | IS NULL、AVG 忽略 NULL |
| 05 号刘洋无职称 | Teacher.Prof = NULL | IS NOT NULL |
| 李强教 101+201、张三丰教 301、王芳教 401 | Course↔Teacher | 教师整体均分比较 |

---

## 2. 基础题（01–05）

### 01 查询所有学生的学号、姓名、班级
```sql
SELECT Sno, Sname, Sclass
FROM Student
ORDER BY Sno;
```
结果：001 张三 202601 / 002 李四 202602 / 003 王五 202601 / 004 赵六 202602 / 005 钱七 202603 / 006 孙八 202603 / 007 周九 202603。

### 02 查询所有女学生的全部信息
```sql
SELECT *
FROM Student
WHERE Ssex = '女';
```
结果：002 李四、004 赵六、006 孙八。

### 03 查询所有职称（Prof）不为空的教师姓名和职称
```sql
SELECT Tname, Prof
FROM Teacher
WHERE Prof IS NOT NULL;
```
要点：NULL 判断只能用 `IS NOT NULL`（NULL 参与任何比较结果都是 NULL，不是 true）。
结果：张三丰 Professor / 李强 AssociateProfessor / 王芳 Lecturer / 赵磊 Lecturer。

### 04 查询课程表中所有课程名称
```sql
SELECT DISTINCT Cname
FROM Course
ORDER BY Cno;
```
结果：数据库 / Java 程序设计 / 线性代数 / 操作系统。

### 05 查询成绩 ≥ 90 的记录（学号、课程号、成绩）
```sql
SELECT Sno, Cno, Grade
FROM Score
WHERE Grade >= 90
ORDER BY Cno, Sno;
```
结果：001/101/92、002/101/95、003/101/98、004/101/91、001/201/95、002/201/90、003/201/96、003/301/91。

---

## 3. 中档题（06–10，排序、聚合、分组、模糊、NULL）

### 06 按班级升序、同班按学号降序
```sql
SELECT Sno, Sname, Sclass
FROM Student
ORDER BY Sclass ASC, Sno DESC;
```
结果：202601: 003、001；202602: 004、002；202603: 007、006、005。

### 07 统计学生总数
```sql
SELECT COUNT(*) AS 学生总数
FROM Student;
```
结果：7。

### 08 每门课程的平均分（课程号、平均分）
```sql
SELECT Cno, AVG(Grade) AS 平均分
FROM Score
GROUP BY Cno
ORDER BY Cno;
```
要点：AVG 自动忽略 NULL（005 的缺考行不拉低 301 的平均分）。
结果：101 → 94、201 → 85、301 → 81、401 → 78。

### 09 姓「张」的学生学号和姓名
```sql
SELECT Sno, Sname
FROM Student
WHERE Sname LIKE '张%';
```
结果：001 张三。

### 10 缺考学生学号与课程号（成绩为空）
```sql
SELECT Sno, Cno
FROM Score
WHERE Grade IS NULL;
```
结果：005 / 301。

---

## 4. 多表连接（11–15，INNER JOIN）

### 11 查询「计算机系」的教师姓名、职称
```sql
SELECT t.Tname, t.Prof
FROM Teacher t
JOIN Department d ON t.DeptNo = d.DeptNo
WHERE d.DeptName = '计算机系';
```
结果：李强 AssociateProfessor、赵磊 Lecturer。

### 12 查询所有学生的学号、姓名 + 选修的课程号和成绩（只显示有成绩记录的学生）
```sql
SELECT s.Sno, s.Sname, sc.Cno, sc.Grade
FROM Student s
JOIN Score sc ON s.Sno = sc.Sno
JOIN Course c ON sc.Cno = c.Cno
ORDER BY s.Sno, sc.Cno;
```
结果共 17 行；007 无成绩记录，整行不出现在结果里（对比第 16 题）。

### 13 查询课程名称、授课教师姓名
```sql
SELECT c.Cname, t.Tname
FROM Course c
JOIN Teacher t ON c.Tno = t.Tno
ORDER BY c.Cno;
```
结果：数据库 李强 / Java 程序设计 李强 / 线性代数 张三丰 / 操作系统 王芳。

### 14 查询学号 001 的学生所选课程名、成绩
```sql
SELECT c.Cname, sc.Grade
FROM Score sc
JOIN Course c ON sc.Cno = c.Cno
WHERE sc.Sno = '001'
ORDER BY c.Cno;
```
结果：数据库 92 / Java 程序设计 95 / 操作系统 77。

### 15 查询所有选修「数据库」课程的学生姓名和成绩
```sql
SELECT s.Sname, sc.Grade
FROM Student s
JOIN Score sc ON s.Sno = sc.Sno
JOIN Course c ON sc.Cno = c.Cno
WHERE c.Cname = '数据库'
ORDER BY s.Sno;
```
结果：张三 92 / 李四 95 / 王五 98 / 赵六 91。

---

## 5. 难题（16–20，左连接、子查询、嵌套、复杂筛选）

### 16 所有学生及选课名称（未选课也要显示，课程名显示 NULL）
```sql
SELECT s.Sname, c.Cname, sc.Grade
FROM Student s
LEFT JOIN Score sc ON s.Sno = sc.Sno
LEFT JOIN Course c ON sc.Cno = c.Cno
ORDER BY s.Sno, c.Cno;
```
结果 18 行；最后一行 `周九, NULL, NULL`。
要点：两个 LEFT JOIN 都不能写成 INNER（INNER 会把 007 整行丢掉）；
Course 的连接键必须顺着数据流向接在 `sc.Cno` 上。

### 17 平均分最高的课程（课程号、课程名、平均分）
```sql
SELECT TOP 1 c.Cno, c.Cname, t.平均分
FROM (
  SELECT Cno, AVG(Grade) AS 平均分
  FROM Score
  GROUP BY Cno
) t
JOIN Course c ON c.Cno = t.Cno
ORDER BY t.平均分 DESC;
```
结果：101 数据库 94。
（标准写法可把 `TOP 1` 换成 `ORDER BY ... OFFSET 0 ROWS FETCH FIRST 1 ROWS ONLY`。）

### 18 没有选修任何课程的学生学号、姓名
```sql
SELECT Sno, Sname
FROM Student
WHERE Sno NOT IN (SELECT Sno FROM Score);
```
结果：007 周九。
等价写法（更稳，不怕子查询出现 NULL）：
```sql
SELECT s.Sno, s.Sname
FROM Student s
LEFT JOIN Score sc ON s.Sno = sc.Sno
WHERE sc.Sno IS NULL;
```

### 19 至少选修 2 门课的学生学号、姓名、选课门数
```sql
SELECT s.Sno, s.Sname, COUNT(sc.Cno) AS 选课门数
FROM Student s
JOIN Score sc ON s.Sno = sc.Sno
GROUP BY s.Sno, s.Sname
HAVING COUNT(sc.Cno) >= 2
ORDER BY s.Sno;
```
结果：001 张三 3 / 002 李四 3 / 003 王五 3 / 004 赵六 3 / 005 钱七 3 / 006 孙八 2。
要点：对"分组后的数量"过滤必须用 HAVING，WHERE 做不到；005 的缺考行 Cno 非 NULL，仍算"选了 3 门课"。

### 20 「李」姓老师所授课程的全部学生成绩（教师名、课程名、学生名、成绩）
```sql
SELECT t.Tname, c.Cname, s.Sname, sc.Grade
FROM Teacher t
JOIN Course c ON c.Tno = t.Tno
JOIN Score sc ON sc.Cno = c.Cno
JOIN Student s ON s.Sno = sc.Sno
WHERE t.Tname LIKE '李%'
ORDER BY t.Tname, c.Cno, s.Sno;
```
结果共 9 行：李强的两门课——数据库 4 行（张三 92 / 李四 95 / 王五 98 / 赵六 91），
Java 程序设计 5 行（张三 95 / 李四 90 / 王五 96 / 赵六 88 / 钱七 56）。

---

## 6. DDL / DML 附加题（21–24）

### 21 创建 Student 表：主键 + 性别 CHECK + 民族默认值
```sql
CREATE TABLE Student (
  Sno    CHAR(10)     PRIMARY KEY,                 -- 主键约束
  Sname  VARCHAR(30)  NOT NULL,
  Ssex   CHAR(2)      CHECK (Ssex IN ('男','女')), -- 检查约束
  Sclass CHAR(6)      NOT NULL,
  Nation VARCHAR(30)  NOT NULL DEFAULT '汉族'       -- 默认值约束
);
```

### 22 插入 008 王小明（男，202601）
```sql
INSERT INTO Student (Sno, Sname, Ssex, Sclass)
VALUES ('008', '王小明', '男', '202601');
-- Nation 不写 → 默认 '汉族'
```

### 23 将 008 的班级改为 202602
```sql
UPDATE Student
SET Sclass = '202602'
WHERE Sno = '008';
```
（执行前职业习惯：`SELECT * FROM Student WHERE Sno = '008'` 预检命中行，忘写 WHERE 会改全表。）

### 24 删除 008 的记录（注意外键）
```sql
DELETE FROM Score   WHERE Sno = '008';   -- 先删子表（被引用方）
DELETE FROM Student WHERE Sno = '008';   -- 再删主表
```
原因：`Score.Sno FOREIGN KEY REFERENCES Student(Sno)`。008 还挂着成绩记录时直接删学生，
SQL Server 会报外键冲突（错误 547）——顺序必须"先子表后主表"。

---

## 7. 压轴题（25–27，嵌套聚合、交集、相关比较）

### 25 每位学生的学号、姓名、选课门数、最高分、最低分、平均分
只统计有选课记录的学生，过滤平均分 > 70，按平均分降序。
```sql
SELECT s.Sno, s.Sname, t.门数, t.最高分, t.最低分, t.平均分
FROM Student s
JOIN (
  SELECT Sno,
         COUNT(Cno)    AS 门数,
         MAX(Grade)    AS 最高分,
         MIN(Grade)    AS 最低分,
         AVG(Grade)    AS 平均分
  FROM Score
  GROUP BY Sno
) t ON s.Sno = t.Sno
WHERE t.平均分 > 70
ORDER BY t.平均分 DESC;
```
结果：003 王五 3/98/91/95 → 002 李四 3/95/85/90 → 001 张三 3/95/77/88 →
004 赵六 3/91/79/86 → 006 孙八 2/76/67/71.5。
（005 钱七平均 (56+80)/2 = 68 ≤ 70 被过滤；007 无记录，INNER JOIN 已排除。）

### 26 同时选修「数据库」和「Java 程序设计」的学生学号、姓名
```sql
SELECT s.Sno, s.Sname
FROM Student s
WHERE s.Sno IN (SELECT Sno FROM Score WHERE Cno = '101')
  AND s.Sno IN (SELECT Sno FROM Score WHERE Cno = '201')
ORDER BY s.Sno;
```
结果：001 张三 / 002 李四 / 003 王五 / 004 赵六。
等价写法：
```sql
SELECT Sno, Sname
FROM Student
WHERE Sno IN (
  SELECT Sno FROM Score WHERE Cno = '101'
  INTERSECT
  SELECT Sno FROM Score WHERE Cno = '201'
);
```

### 27 课程平均分高于"该课程授课老师所教全部课程平均分"的课程
```sql
SELECT c.Cno, c.Cname, t.Tname,
       ca.课程平均分, ta.教师整体平均分
FROM Course c
JOIN Teacher t ON c.Tno = t.Tno
JOIN (
  SELECT Cno, AVG(Grade) AS 课程平均分
  FROM Score
  GROUP BY Cno
) ca ON c.Cno = ca.Cno
JOIN (
  SELECT cc.Tno, AVG(sc.Grade) AS 教师整体平均分
  FROM Score sc
  JOIN Course cc ON sc.Cno = cc.Cno
  GROUP BY cc.Tno
) ta ON t.Tno = ta.Tno
WHERE ca.课程平均分 > ta.教师整体平均分
ORDER BY c.Cno;
```
结果：仅一行 **101 数据库 李强 94 / 89**。
推导：李强整体均分 (92+95+98+91 + 95+90+96+88+56) / 9 = 801/9 = 89 →
101 课程均分 94 > 89 命中、201 均分 85 < 89 不命中；
张三丰只教 301（81 = 81）、王芳只教 401（78 = 78），严格大于不成立。
注意"教师整体均分"按**全部成绩记录**算（89），不是两门课均分再平均（89.5）——这是本题最容易理解偏的点。

---

## 附：与 SQL Harbor 沙箱的对应关系

沙箱练习把本题库 27 题实现为 `ex-unis-01` ~ `ex-unis-27`（`src/shared/exercises.ts` 中
「第 7 课」），表结构与本文档一致（沙箱用 SQLite 方言：`INTEGER/TEXT/REAL`，
判题引擎负责转译执行 T-SQL 风格的学员语句）。运行
`npx tsc -p tsconfig.main.json && node scripts/smoke.mjs`
可一键验证全部 27 题的参考答案（当前 40/40 通过）。
