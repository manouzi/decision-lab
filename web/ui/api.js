// Client de l'API locale. Toutes les requêtes restent sur 127.0.0.1.
async function requete(methode, url, corps) {
  const r = await fetch(url, {
    method: methode,
    headers: corps === undefined ? {} : { "Content-Type": "application/json" },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  if (!r.ok) {
    let detail = r.statusText;
    try { detail = (await r.json()).detail ?? detail; } catch {}
    throw new Error(`${methode} ${url} : ${r.status} ${typeof detail === "string" ? detail : JSON.stringify(detail)}`);
  }
  return r.status === 204 ? null : r.json();
}

export const api = {
  get: (url) => requete("GET", url),
  post: (url, corps) => requete("POST", url, corps ?? {}),
  put: (url, corps) => requete("PUT", url, corps ?? {}),
  patch: (url, corps) => requete("PATCH", url, corps ?? {}),
  del: (url) => requete("DELETE", url),
};
