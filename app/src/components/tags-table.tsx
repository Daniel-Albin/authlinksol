import Link from "next/link";
import { LocalTime } from "./local-time";
import { TagStatusChip, table } from "./dashboard";
import { Mono } from "./ui";
import type { listTags } from "@/server/dashboard";

export function TagsTable({ rows, showProduct = true }: { rows: Awaited<ReturnType<typeof listTags>>; showProduct?: boolean }) {
  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <thead>
          <tr>
            <th className={table.th}>Serial</th>
            {showProduct && <th className={`${table.th} ${table.optional}`}>Product</th>}
            <th className={table.th}>Status</th>
            <th className={`${table.th} text-right`}>Genuine taps</th>
            <th className={`${table.th} ${table.optional}`}>Last tap</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id} className={table.row}>
              <td className={table.td}>
                <Link href={`/dashboard/tags/${t.id}`} className="hover:underline">
                  <Mono>{t.serial ?? t.uid}</Mono>
                </Link>
              </td>
              {showProduct && <td className={`${table.td} ${table.optional}`}>{t.product}</td>}
              <td className={table.td}>
                <TagStatusChip status={t.status} />
              </td>
              <td className={`${table.td} tabular text-right`}>{t.genuine}</td>
              <td className={`${table.td} ${table.optional} text-ink-soft`}>{t.lastTap ? <LocalTime iso={new Date(t.lastTap).toISOString()} short /> : <span className="text-muted">Never</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
