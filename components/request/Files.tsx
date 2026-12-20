"use client";
import { Paperclip } from "lucide-react";
import { useId, useRef, useState } from "react";
import { prepareUploads } from "@/app/actions/request";
import { proCopy } from "@/lib/proCopy";
import { requestCopy } from "@/lib/requestCopy";
import { ACCEPT, MAX_BYTES, MAX_FILES, extOf } from "@/lib/requests/files";
import type { UploadedFile } from "@/lib/requests/parse";
import type { Locale } from "@/lib/site";

const size = (n: number, lang: Locale) => {
  const [k, m] = lang === "fr" ? ["Ko", "Mo"] : ["KB", "MB"];
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} ${k}` : `${(n / 1024 / 1024).toFixed(1)} ${m}`;
};

/** the files a client adds to a request: picked, checked, then sent straight to storage on one-time links */
export function useFiles(lang: Locale) {
  const c = proCopy[lang];
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  // files already sent for this list: a second try (a typo in the phone) does not send them again
  const sent = useRef<{ key: string; files: UploadedFile[] } | null>(null);

  const add = (picked: FileList | null) => {
    if (!picked?.length) return;
    const next = [...files];
    let err: string | null = null;
    for (const f of Array.from(picked)) {
      if (!extOf(f.name)) { err = c.fileErrors.type(f.name); continue; }
      if (f.size > MAX_BYTES || f.size === 0) { err = c.fileErrors.size(f.name); continue; }
      if (next.length >= MAX_FILES) { err = c.fileErrors.count; break; }
      if (!next.some((x) => x.name === f.name && x.size === f.size)) next.push(f);
    }
    setFiles(next);
    setError(err);
  };
  const removeAt = (i: number) => { setFiles(files.filter((_, j) => j !== i)); setError(null); };
  const clear = () => { setFiles([]); setError(null); sent.current = null; };

  const upload = async (): Promise<{ files: UploadedFile[] } | null> => {
    const key = files.map((f) => `${f.name}:${f.size}:${f.lastModified}`).join("|");
    if (sent.current?.key === key) return { files: sent.current.files };
    const prep = await prepareUploads(files.map((f) => ({ name: f.name, size: f.size })));
    if (!prep.ok) return null;
    const ok = await Promise.all(prep.slots.map((s, i) =>
      fetch(s.url, { method: "PUT", body: files[i], headers: { "content-type": s.mime } }).then((x) => x.ok, () => false)));
    if (ok.some((x) => !x)) return null;
    const out = prep.slots.map((s, i) => ({ path: s.path, name: files[i].name }));
    sent.current = { key, files: out };
    return { files: out };
  };

  return { files, error, add, removeAt, clear, upload };
}

export function FilesField({ att, lang, busy }: { att: ReturnType<typeof useFiles>; lang: Locale; busy: boolean }) {
  const c = proCopy[lang];
  const ids = { files: useId(), filesHint: useId(), fileError: useId() };
  return (
    <div className="field-files" role="group" aria-labelledby={ids.files}>
      <span id={ids.files} className="field-files__label">{c.files}<em className="field-optional"> ({requestCopy[lang].optional})</em></span>
      <small id={ids.filesHint} className="field-hint">{c.filesHint}</small>
      {att.files.length > 0 && (
        <ul className="file-list" data-file-list>
          {att.files.map((f, i) => (
            <li key={`${f.name}-${f.size}`}>
              <span className="file-list__name">{f.name}</span>
              <span className="file-list__size">{size(f.size, lang)}</span>
              <button type="button" className="file-list__remove" onClick={() => att.removeAt(i)} aria-label={c.remove(f.name)} disabled={busy}>×</button>
            </li>
          ))}
        </ul>
      )}
      {att.files.length < MAX_FILES && (
        <label className="btn btn--secondary file-add">
          <Paperclip aria-hidden="true" strokeWidth={1.5} size={18} />
          {c.addFiles}
          <input
            type="file" name="files" multiple accept={ACCEPT} className="file-add__input" disabled={busy}
            aria-describedby={[ids.filesHint, att.error && ids.fileError].filter(Boolean).join(" ")}
            onChange={(e) => { att.add(e.currentTarget.files); e.currentTarget.value = ""; }}
          />
        </label>
      )}
      {att.error && <small id={ids.fileError} className="form-error" role="alert">{att.error}</small>}
    </div>
  );
}
