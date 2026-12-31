/**
 * The model's answer. Only bold text and bullet points are understood. Links and
 * images stay plain text on purpose: an instruction hidden in an imported note
 * could otherwise make the page load an address with the user's figures in it.
 */
export default function AnswerText({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) {
      blocks.push({ list: false, lines: [] });
      continue;
    }
    const bullet = /^[-*•]\s+(.*)/.exec(line);
    const last = blocks.at(-1);
    if (last && last.lines.length > 0 && last.list === Boolean(bullet)) last.lines.push(bullet?.[1] ?? line);
    else blocks.push({ list: Boolean(bullet), lines: [bullet?.[1] ?? line] });
  }
  return (
    <div className="space-y-3 text-lg leading-relaxed text-ink">
      {blocks
        .filter((b) => b.lines.length > 0)
        .map((b, i) =>
          b.list ? (
            <ul key={i} className="ml-5 list-disc space-y-1.5 text-body marker:text-action">
              {b.lines.map((l, j) => (
                <li key={j}>{bold(l)}</li>
              ))}
            </ul>
          ) : (
            <p key={i}>{bold(b.lines.join(" "))}</p>
          )
        )}
    </div>
  );
}

/** Models group the digits of rupees in every possible way: ₹300,000, or even ₹2,500,00. */
const tidyRupees = (line: string) => line.replace(/₹\s?(\d[\d,]*)/g, (_, digits: string) => `₹${Number(digits.replaceAll(",", "")).toLocaleString("en-IN")}${digits.endsWith(",") ? "," : ""}`);

const bold = (line: string) =>
  tidyRupees(line).split(/\*\*(.+?)\*\*/).map((part, i) =>
    i % 2 ? (
      <strong key={i} className="font-semibold text-ink">
        {part}
      </strong>
    ) : (
      part
    )
  );
