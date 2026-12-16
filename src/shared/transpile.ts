// 方言转译层：把 T-SQL / Oracle 的常见写法翻译成 SQLite 能执行的等价语句。
// 目标不是完全兼容（那是 SQL Server 的事），而是让教学阶段 95% 的练习语句能直接跑通，
// 并在结果里标注哪些是"方言语法，真实数据库里写法不同"。
//
// 原则：只做安全的高置信度替换，遇到不确定的语法就原样交给 SQLite，
// 让学员看到真实报错——报错本身也是学习材料。
//
// 注意：JS 正则不支持行内 (?i)，本文件统一用正则字面量 + 'i' 标志。

export interface TranspileResult {
  sql: string;
  // 做了哪些方言处理（用于 UI 提示）
  notes: string[];
}

// 判断某处出现的标识符是否是"裸露的"（前后都不是 \w 或 $）
function replaceWord(src: string, word: string, replacement: string): string {
  const re = new RegExp(`(?<![\\w$])${word}(?![\\w$])`, 'gi');
  return src.replace(re, replacement);
}

/**
 * @param sql 单条语句（多语句切分由执行层负责）
 * @param dialect 当前学习语境
 */
export function transpile(sql: string, dialect: 'tsql' | 'oracle' | 'plsql'): TranspileResult {
  let out = sql;
  const notes: string[] = [];

  if (dialect === 'tsql') {
    // 方括号标识符：SQLite 不支持 []，转成双引号
    const hadBracket = /\[\w+\]/.test(out);
    out = out.replace(/\[([^\]]+)\]/g, '"$1"');
    if (hadBracket) notes.push('方括号 [] 标识符（SQL Server 写法）已转译；SQLite 用双引号');

    // TOP n -> 追加 LIMIT n（只处理 "SELECT TOP n ..."，且 n 为字面量）
    const sm = out.match(/^(\s*SELECT\s)TOP\s*(\d+)(\s*)/i);
    if (sm) {
      out = out.replace(/^(\s*SELECT\s)TOP\s*(\d+)(\s*)/i, '$1');
      out = out + `\nLIMIT ${sm[2]}`;
      notes.push('TOP n 已转译成 LIMIT n（真实 SQL Server 用 TOP）');
    }
    // ISNULL(x, y) -> COALESCE(x, y)
    if (/\bISNULL\s*\(/i.test(out)) {
      out = replaceWord(out, 'ISNULL', 'COALESCE');
      notes.push('ISNULL() 已转译成 COALESCE()（SQL Server 专有）');
    }
    // GETDATE() -> datetime('now','localtime')
    if (/GETDATE\s*\(\s*\)/i.test(out)) {
      out = out.replace(/GETDATE\s*\(\s*\)/gi, "datetime('now','localtime')");
      notes.push('GETDATE() 已转译（真实 SQL Server 返回 datetime）');
    }
    // CHARINDEX(a, b) -> INSTR(b, a)
    if (/CHARINDEX\s*\(/i.test(out)) {
      out = out.replace(/CHARINDEX\s*\(\s*([^,()]+),\s*([^()]+)\)/gi, 'INSTR($2, $1)');
      notes.push('CHARINDEX() 已转译成 INSTR()（注意参数顺序相反）');
    }
    // LEN -> LENGTH
    if (/\bLEN\s*\(/i.test(out)) {
      out = replaceWord(out, 'LEN', 'LENGTH');
      notes.push('LEN() 已转译成 LENGTH()');
    }
  }

  if (dialect === 'oracle' || dialect === 'plsql') {
    // NVL(x, y) -> COALESCE(x, y)
    if (/\bNVL\s*\(/i.test(out)) {
      out = out.replace(/\bNVL\s*\(/gi, 'COALESCE(');
      notes.push('NVL() 已转译成 COALESCE()（Oracle 专有）');
    }
    // SYSDATE -> date('now','localtime')
    if (/\bSYSDATE\b(?!\.)/i.test(out)) {
      out = out.replace(/\bSYSDATE\b(?!\.)/gi, "date('now','localtime')");
      notes.push('SYSDATE 已转译（真实 Oracle 里它是当前时间）');
    }
    // ROWNUM：教学范围仅出现在"前 n 行"语境
    if (/\bROWNUM\b/i.test(out)) {
      notes.push('ROWNUM 为 Oracle 专有；真实 Oracle 用它限行数，沙箱里等价于 LIMIT');
      // WHERE ROWNUM <= n -> 该子查询/语句 LIMIT n
      const rw = out.match(/WHERE\s+ROWNUM\s*<=\s*(\d+)/i);
      if (rw) {
        out = out.replace(/WHERE\s+ROWNUM\s*<=\s*(\d+)/i, 'LIMIT ' + rw[1]);
        notes.push('ROWNUM <= n 已转译成 LIMIT n');
      }
    }
    // FETCH FIRST n ROWS ONLY -> 追加 LIMIT n（SQL:2008 标准分页，SQLite 不支持 FETCH 子句）
    const ff = out.match(/\bFETCH\s+FIRST\s+(\d+)\s+ROWS?\s+ONLY\b/i);
    if (ff) {
      out = out.replace(/\bFETCH\s+FIRST\s+(?:\d+)\s+ROWS?\s+ONLY\b/i, '');
      out = out + `\nLIMIT ${ff[1]}`;
      notes.push('FETCH FIRST n ROWS ONLY 已转译成 LIMIT n（真实 Oracle 用 FETCH 子句）');
    }
    // TO_CHAR/TO_DATE 不转译，仅提示
    if (/\bTO_CHAR\s*\(/i.test(out)) notes.push('TO_CHAR() 沙箱内不转译；真实 Oracle 会格式化输出');
    // Oracle 数据类型映射（建表场景）
    if (/\bVARCHAR2\s*\(/i.test(out) || /\bNUMBER\s*\(/i.test(out) || /\bCLOB\b/i.test(out)) {
      out = out
        .replace(/\bVARCHAR2\s*\(\s*\d+\s*\)/gi, 'TEXT')
        .replace(/\bNVARCHAR2\s*\(\s*\d+\s*\)/gi, 'TEXT')
        .replace(/\bCHAR\s*\(\s*\d+\s*\)/gi, 'TEXT')
        .replace(/\bNCHAR\s*\(\s*\d+\s*\)/gi, 'TEXT')
        .replace(/\bNUMBER\s*\(\s*\d+\s*,\s*\d+\s*\)/gi, 'REAL')
        .replace(/\bNUMBER\s*\(\s*\d+\s*\)/gi, 'INTEGER')
        .replace(/\bNUMBER\b/gi, 'REAL')
        .replace(/\bCLOB\b/gi, 'TEXT')
        .replace(/\bDATE\b/gi, 'TEXT');
      notes.push('Oracle 数据类型已映射（VARCHAR2/NUMBER/CHAR/CLOB/DATE）');
    }
  }

  out = out.trim();
  return { sql: out, notes };
}

/** 一条 SQL 是否为"教学上安全的 DDL"（CREATE/DROP/ALTER）。 */
export function isDdl(sql: string): boolean {
  return /^\s*(create|drop|alter)\b/i.test(sql);
}

/** 是否为查询语句。 */
export function isSelect(sql: string): boolean {
  return /^\s*select\b/i.test(sql) || /^\s*with\b/i.test(sql);
}

/** 去掉字符串字面量内容后，安全地按分号切分多条语句。 */
export function splitStatements(sql: string): string[] {
  const parts: string[] = [];
  let cur = '';
  let inStr = false;
  let inLineComment = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (inLineComment) {
      cur += ch;
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inStr) {
      cur += ch;
      if (ch === "'") {
        if (sql[i + 1] === "'") {
          cur += "'";
          i++;
        } else inStr = false;
      }
      continue;
    }
    if (ch === "'") {
      inStr = true;
      cur += ch;
      continue;
    }
    if (ch === '-' && sql[i + 1] === '-') {
      inLineComment = true;
      cur += ch;
      continue;
    }
    if (ch === ';') {
      if (cur.trim()) parts.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}
