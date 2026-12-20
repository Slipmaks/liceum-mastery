import { codeBlocks, inlineCode } from "@/lib/format";

/** Text with `inline code`; keeps line breaks. Inline elements only, so it fits in labels and paragraphs. */
export function CodeText({ text }: { text: string }) {
  return (
    <span className="whitespace-pre-wrap">
      {inlineCode(text).map((p, i) =>
        p.code ? (
          <code key={i} className="rounded bg-muted px-1 font-mono text-[0.9em]">
            {p.text}
          </code>
        ) : (
          p.text
        ),
      )}
    </span>
  );
}

/** A question prompt: ``` blocks become monospace code blocks that keep indentation. */
export function PromptText({ text }: { text: string }) {
  return codeBlocks(text).map((p, i) =>
    p.code ? (
      <code
        key={i}
        className="my-2 block overflow-x-auto rounded-md bg-muted px-3 py-2 font-mono text-sm leading-relaxed font-normal whitespace-pre"
      >
        {p.text}
      </code>
    ) : (
      <CodeText key={i} text={p.text} />
    ),
  );
}
