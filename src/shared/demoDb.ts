// 演示数据库「shop」：内置沙箱的默认数据源。
// 学员从第一课起就用这套数据，避免从零建库的挫败感；
// 学"建库建表"的课程时，练习沙箱会用独立的空库 + seed。
//
// 语法保持三种方言通用（T-SQL / Oracle / PL-SQL 教学语境），
// 方言特有函数（ISNULL/NVL、TOP/FETCH、SYSDATE）在练习题里单独教。

export const DEMO_DB = 'shop';

export const DEMO_SEED = `
-- 商品类别
CREATE TABLE categories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);
INSERT INTO categories VALUES (1, '手机');
INSERT INTO categories VALUES (2, '电脑');
INSERT INTO categories VALUES (3, '配件');

-- 员工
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

-- 客户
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

-- 订单
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL,
  amount REAL NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('paid','pending','cancelled')),
  ordered_at TEXT NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id)
);
INSERT INTO orders VALUES (101, 1, 29999.0, 'paid', '2026-03-02');
INSERT INTO orders VALUES (102, 2, 15800.0, 'paid', '2026-04-18');
INSERT INTO orders VALUES (103, 1, 899.0, 'pending', '2026-05-06');
INSERT INTO orders VALUES (104, 3, 6400.0, 'cancelled', '2026-05-30');
INSERT INTO orders VALUES (105, 4, 43200.0, 'paid', '2026-06-11');
INSERT INTO orders VALUES (106, 2, 760.0, 'paid', '2026-08-09');
INSERT INTO orders VALUES (107, 3, 12800.0, 'pending', '2026-09-22');
INSERT INTO orders VALUES (108, 4, 3500.0, 'paid', '2026-11-03');

-- 订单明细
CREATE TABLE order_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL,
  product TEXT NOT NULL,
  qty INTEGER NOT NULL,
  price REAL NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id)
);
INSERT INTO order_items VALUES (1, 101, '旗舰手机 512G', 2, 14999.0);
INSERT INTO order_items VALUES (2, 101, '快充头 65W', 1, 100.0);
INSERT INTO order_items VALUES (3, 102, '轻薄笔记本 14寸', 1, 15800.0);
INSERT INTO order_items VALUES (4, 103, '无线鼠标', 1, 899.0);
INSERT INTO order_items VALUES (5, 104, '机械键盘', 1, 6400.0);
INSERT INTO order_items VALUES (6, 105, '工作站 48G', 1, 42000.0);
INSERT INTO order_items VALUES (7, 105, '显示器 27寸', 1, 1200.0);
INSERT INTO order_items VALUES (8, 106, '移动硬盘 2T', 1, 760.0);
INSERT INTO order_items VALUES (9, 107, '路由器 5G', 1, 12800.0);
INSERT INTO order_items VALUES (10, 108, '降噪耳机', 1, 3500.0);
`;
