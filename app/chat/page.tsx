"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { AlertTriangle, FileText, Loader2, Send } from "lucide-react";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import type { ChatReply, ChatRow } from "@/lib/types";

type Turn = { question: string; reply?: ChatReply; error?: string };

const EXAMPLES = ["Show invoices over 1,000", "Total amount by supplier", "Which invoices need review?", "Find the words “late payment”"];

export default function ChatPage() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  // braces matter: newer browsers return a value from scrollIntoView, which React would call as a cleanup function
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [turns]);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    // a follow-up ("only those that need review") builds on the last search that worked
    const previous = [...turns].reverse().find((t) => t.reply)?.reply?.plan ?? null;
    setBusy(true);
    setText("");
    setTurns((all) => [...all, { question: q }]);
    const finish = (result: Partial<Turn>) => setTurns((all) => [...all.slice(0, -1), { question: q, ...result }]);
    try {
      finish({ reply: await api.chat(q, previous) });
    } catch (err) {
      finish({ error: err instanceof Error ? err.message : "The search failed. Try again." });
    } finally {
      setBusy(false);
    }
  }

  const submit = (e: FormEvent) => { e.preventDefault(); void ask(text); };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Chat</h1>
          <p className="page-sub">Type an invoice number, or ask in plain language. Each answer says how it was searched.</p>
        </div>
        {turns.length > 0 && <button type="button" className="btn btn-sm" disabled={busy} onClick={() => setTurns([])}>New chat</button>}
      </div>

      {!turns.length && (
        <div className="chips" style={{ marginBottom: 16 }}>
          {EXAMPLES.map((ex) => <button key={ex} type="button" className="chip" onClick={() => void ask(ex)}>{ex}</button>)}
        </div>
      )}

      <div className="stack" aria-live="polite">
        {turns.map((t, i) => (
          <section key={i} className="card">
            <div className="card-head"><h2 className="card-title">{t.question}</h2>{t.reply && <span className="tag">{t.reply.method}</span>}</div>
            <div className="card-body">
              {!t.reply && !t.error && <span className="row"><Loader2 size={15} className="spin" /> Searching…</span>}
              {t.error && <div className="alert alert-error" role="alert"><AlertTriangle size={16} /><div>{t.error}</div></div>}
              {t.reply && <Reply reply={t.reply} />}
            </div>
          </section>
        ))}
        <div ref={end} />
      </div>

      <form onSubmit={submit} className="card card-pad" style={{ marginTop: 16 }}>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input className="input" style={{ height: 40, flex: 1 }} value={text} maxLength={500} aria-label="Message"
            placeholder="INV-8821, or: invoices from Acme over 1,000 in March" onChange={(e) => setText(e.target.value)} />
          <button className="btn btn-primary" style={{ height: 40 }} disabled={busy || !text.trim()}><Send size={15} /> Send</button>
        </div>
      </form>
    </div>
  );
}

function Reply({ reply }: { reply: ChatReply }) {
  const searched = Object.entries(reply.searched).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join(", ");
  return (
    <>
      <p className="answer">{reply.answer}</p>
      {searched && <div className="muted small" style={{ marginTop: 8 }}>Searched for {searched}</div>}
      {reply.notes.map((n) => <div key={n} className="muted small" style={{ marginTop: 4 }}>{n}</div>)}
      {reply.method === "Cross-verification" && <Link className="link" href="/cross-verify">Open Cross-verify</Link>}
      {reply.rows.length > 0 && (
        <div className="chips" style={{ marginTop: 14 }}>
          {reply.rows.map((r, i) => <Source key={`${r.document_id}-${i}`} row={r} />)}
        </div>
      )}
    </>
  );
}

function Source({ row }: { row: ChatRow }) {
  return (
    <Link href={`/documents/${row.document_id}`} className="cite" title={row.snippet || "Open this document"}>
      <FileText size={14} />
      <span>{row.invoice_number || row.filename}</span>
      {row.supplier_name && <span className="muted small">{row.supplier_name}</span>}
      {row.total != null && <span className="mono muted">{money(row.total, row.currency)}</span>}
      {row.needs_review && <span className="muted small">needs review</span>}
    </Link>
  );
}
