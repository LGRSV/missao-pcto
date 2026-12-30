// Liga o app ao servidor do PC de casa: mesmos dados no celular e no computador, e avisos com o app fechado.
import { juntar } from "./estado.js";
const CH = "missaopcto.nuvem", ONDE = ["https://raw.githubusercontent.com/LGRSV/missao-pcto/servidor-pc/servidor.json", "https://api.github.com/repos/LGRSV/missao-pcto/contents/servidor.json?ref=servidor-pc"];
let N = {}; try { N = JSON.parse(localStorage.getItem(CH) || "{}"); } catch { /* sem armazenamento */ }
const guardar = () => { try { localStorage.setItem(CH, JSON.stringify(N)); } catch { /* idem */ } };
// Dentro do Cronos quem leva os dados é ele, com o login do João: sem código e sem procurar o PC.
export const CRONOS = (() => { try { return self !== top && parent.ESTUDO || null; } catch { return null; } })();
export const ligado = () => !!(CRONOS || N.token), comAvisos = () => !!N.push, ultima = () => N.quando || 0;

// O endereço do PC muda quando ele reinicia. O primeiro lugar demora até 5 min para atualizar; o segundo é na hora.
async function endereco(velho) {
  for (const o of ONDE) {
    try { const j = await (await fetch(o, { cache: "no-store" })).json(), u = j.url?.includes("trycloudflare") ? j.url : JSON.parse(atob(j.content)).url; if (u && u !== velho) return u; } catch { /* tenta o próximo */ }
  }
  if (velho) return velho; throw new Error("Não achei o PC de casa. Tente de novo em alguns minutos.");
}
async function pedir(rota, corpo, novaUrl) {
  if (CRONOS) return CRONOS(corpo);
  if (!N.url || novaUrl) { N.url = await endereco(N.url); guardar(); }
  let r;
  try {
    r = await fetch(N.url + rota, { method: corpo ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(N.token ? { Authorization: "Bearer " + N.token } : {}) }, body: corpo && JSON.stringify(corpo), signal: AbortSignal.timeout(12000) });
    if (r.status >= 502) throw new Error("fora do ar");
  } catch (e) { if (novaUrl) throw new Error("O PC de casa não respondeu."); return pedir(rota, corpo, true); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && N.token) { N = { url: N.url }; guardar(); }
  if (!r.ok) throw new Error(j.erro || "Erro " + r.status);
  return j;
}
export const chave = async () => ligado() ? (await pedir("/api/" + (CRONOS ? "estado" : "chave"))).chave : null; // abre as aulas cifradas
export async function parear(codigo) { const j = await pedir("/api/parear", { codigo: codigo.trim(), aparelho: /iPhone|iPad/.test(navigator.userAgent) ? "iPhone" : "Computador" }); N.token = j.token; guardar(); }
export function desligar() { N = {}; guardar(); }

let rodando = null;
// ler() devolve o estado do aparelho; aplicar(estado) grava o resultado junto
export function sincronizar(ler, aplicar) {
  if (!ligado()) return Promise.resolve(false);
  return rodando ??= (async () => {
    for (let i = 0; i < 3; i++) {
      const { estado, versao } = await pedir("/api/estado");
      const junto = estado ? juntar(ler(), estado) : ler();
      const r = await pedir("/api/estado", { estado: { ...junto, log: [] }, versao });
      if (r.conflito) continue;
      aplicar(estado ? juntar(ler(), junto) : ler()); N.quando = Date.now(); guardar(); return true;
    }
    return false;
  })().finally(() => { rodando = null; });
}
export async function ligarAvisos() {
  const reg = await navigator.serviceWorker.ready;
  if (!reg.pushManager) throw new Error("Abra pelo ícone na Tela de Início para receber avisos.");
  const { chave } = await pedir("/api/vapid"), b = atob(chave.replace(/-/g, "+").replace(/_/g, "/"));
  const key = Uint8Array.from(b, (c) => c.charCodeAt(0));
  let sub = await reg.pushManager.getSubscription();
  if (sub && String(new Uint8Array(sub.options.applicationServerKey || [])) !== String(key)) { await sub.unsubscribe(); sub = null; }
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await pedir("/api/inscrever", { sub: sub.toJSON() }); N.push = true; guardar();
}
export const testarAviso = () => pedir("/api/testar", {});
