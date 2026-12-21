async function req(url, opts) {
  const res = await fetch(url, opts);
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}
const json = (method) => (url, body) =>
  req(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export const api = {
  get: (url) => req(url),
  post: json("POST"),
  patch: json("PATCH"),
  del: (url) => req(url, { method: "DELETE" }),
  upload(file, groupId) {
    const fd = new FormData();
    fd.append("file", file);
    if (groupId) fd.append("group_id", groupId);
    return req("/api/receipts/upload", { method: "POST", body: fd });
  },
};
