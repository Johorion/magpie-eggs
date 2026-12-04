import { useMemo } from "react";
import { cn } from "@/lib/utils";

function inline(text: string) {
  const out: React.ReactNode[] = [];
  let rest = text;
  let k = 0;
  const pattern = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\[[^\]]+\]\([^)]+\))/;
  while (rest.length) {
    const m = pattern.exec(rest);
    if (!m) {
      out.push(rest);
      break;
    }
    if (m.index > 0) out.push(rest.slice(0, m.index));
    const token = m[0];
    if (token.startsWith("`")) {
      out.push(
        <code key={`c${k++}`} className="rounded-[5px] bg-bg-2 px-1.5 py-0.5 font-mono text-[0.86em] text-ink">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**")) {
      out.push(
        <strong key={`b${k++}`} className="font-semibold text-ink">
          {token.slice(2, -2)}
        </strong>
      );
    } else {
      const label = token.slice(1, token.indexOf("]"));
      const href = token.slice(token.indexOf("](") + 2, -1);
      out.push(
        <a
          key={`a${k++}`}
          href={href}
          target="_blank"
          rel="noreferrer"
          className="text-ink underline decoration-border underline-offset-[3px] hover:decoration-ink"
        >
          {label}
        </a>
      );
    }
    rest = rest.slice(m.index + token.length);
  }
  return out;
}

const isTableRow = (line: string) => /^\s*\|.*\|\s*$/.test(line);
const isTableRule = (line: string) => /^\s*\|[\s:|-]+\|\s*$/.test(line);
const cellsOf = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());

/** 极简 Markdown：标题 / 列表 / 代码块 / 引用 / 表格 / 分隔线 / 行内格式。 */
export function Markdown({ source }: { source: string }) {
  const nodes = useMemo(() => {
    const lines = source.split(/\r?\n/);
    const out: React.ReactNode[] = [];
    let buffer: string[] = [];
    let listKind: "ul" | "ol" | null = null;
    let inCode = false;
    let code: string[] = [];
    let key = 0;

    const flush = () => {
      if (!buffer.length) return;
      if (listKind === "ul") {
        out.push(
          <ul key={`u${key++}`} className="my-2.5 list-disc space-y-1.5 pl-5 text-[15px] leading-[1.6] text-ink-2">
            {buffer.map((item, i) => (
              <li key={i}>{inline(item)}</li>
            ))}
          </ul>
        );
      } else if (listKind === "ol") {
        out.push(
          <ol key={`o${key++}`} className="my-2.5 list-decimal space-y-1.5 pl-5 text-[15px] leading-[1.6] text-ink-2">
            {buffer.map((item, i) => (
              <li key={i}>{inline(item)}</li>
            ))}
          </ol>
        );
      } else {
        out.push(
          <p key={`p${key++}`} className="my-2.5 text-[15px] leading-[1.65] text-ink-2">
            {inline(buffer.join(" "))}
          </p>
        );
      }
      buffer = [];
      listKind = null;
    };

    for (let i = 0; i < lines.length; i += 1) {
      const raw = lines[i];
      const line = raw.replace(/\s+$/, "");

      // 代码块
      if (/^```/.test(line)) {
        if (inCode) {
          out.push(
            <pre
              key={`pre${key++}`}
              className="scrollbar-none my-3 overflow-x-auto rounded-xl bg-bg-2 p-3.5 font-mono text-[12.5px] leading-[1.65] text-ink-2"
            >
              {code.join("\n")}
            </pre>
          );
          code = [];
          inCode = false;
        } else {
          flush();
          inCode = true;
        }
        continue;
      }
      if (inCode) {
        code.push(raw);
        continue;
      }

      // 分隔线
      if (/^\s*([-*_])\s*(\1\s*){2,}$/.test(line)) {
        flush();
        out.push(<hr key={`hr${key++}`} className="my-6 border-0 border-t border-border/70" />);
        continue;
      }

      // 表格
      if (isTableRow(line)) {
        flush();
        const block: string[] = [];
        while (i < lines.length && isTableRow(lines[i].replace(/\s+$/, ""))) {
          block.push(lines[i].replace(/\s+$/, ""));
          i += 1;
        }
        i -= 1;
        const ruleIndex = block.findIndex(isTableRule);
        const head = ruleIndex > 0 ? cellsOf(block[0]) : null;
        const body = block.filter((row, idx) => !isTableRule(row) && !(head && idx === 0)).map(cellsOf);
        out.push(
          <div key={`tbl${key++}`} className="scrollbar-none my-3 overflow-x-auto rounded-xl border border-border/70">
            <table className="w-full border-collapse text-left text-[13px]">
              {head && (
                <thead>
                  <tr className="bg-bg-2">
                    {head.map((cell, ci) => (
                      <th key={ci} className="px-3 py-2 font-medium text-ink-3 whitespace-nowrap">
                        {inline(cell)}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                {body.map((row, ri) => (
                  <tr key={ri} className="border-t border-border/60">
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-3 py-2 align-top text-ink-2">
                        {inline(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      // 引用
      if (/^\s*>\s?/.test(line)) {
        flush();
        const quote: string[] = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          quote.push(lines[i].replace(/^\s*>\s?/, ""));
          i += 1;
        }
        i -= 1;
        out.push(
          <blockquote
            key={`q${key++}`}
            className="my-3 border-l-2 border-border pl-3.5 text-[14.5px] leading-[1.6] text-ink-2"
          >
            {inline(quote.join(" "))}
          </blockquote>
        );
        continue;
      }

      // 标题
      const heading = /^(#{1,4})\s+(.*)$/.exec(line);
      if (heading) {
        flush();
        const level = heading[1].length;
        out.push(
          <h3
            key={`h${key++}`}
            className={cn(
              "mt-6 mb-2 font-semibold tracking-[-0.01em] text-ink",
              level === 1 ? "text-[20px]" : level === 2 ? "text-[17px]" : "text-[15.5px]"
            )}
          >
            {inline(heading[2])}
          </h3>
        );
        continue;
      }

      // 列表
      if (/^\s*[-*+]\s+/.test(line)) {
        if (listKind !== "ul") {
          flush();
          listKind = "ul";
        }
        buffer.push(line.replace(/^\s*[-*+]\s+/, ""));
        continue;
      }
      if (/^\s*\d+[.)]\s+/.test(line)) {
        if (listKind !== "ol") {
          flush();
          listKind = "ol";
        }
        buffer.push(line.replace(/^\s*\d+[.)]\s+/, ""));
        continue;
      }

      if (!line.trim()) {
        flush();
        continue;
      }

      if (listKind) flush();
      buffer.push(line.trim());
    }

    if (inCode && code.length) {
      out.push(
        <pre
          key={`pre${key++}`}
          className="scrollbar-none my-3 overflow-x-auto rounded-xl bg-bg-2 p-3.5 font-mono text-[12.5px] leading-[1.65] text-ink-2"
        >
          {code.join("\n")}
        </pre>
      );
    }
    flush();
    return out;
  }, [source]);

  return <div className="[word-break:break-word]">{nodes}</div>;
}
