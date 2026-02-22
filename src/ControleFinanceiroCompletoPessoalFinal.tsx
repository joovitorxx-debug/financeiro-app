import React, { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { PlusCircle, Mic, Trash2, Wallet, ArrowDownCircle, ArrowUpCircle, CreditCard, Download, Upload, RotateCcw, CheckCircle2, BarChart3, Target, FileText } from "lucide-react";

const KEY = "financeiro_controle_completo_pessoal_final_v1";

const CONTAS = [
  { id: "maquininha", nome: "Maquininha", pessoa: "mei" },
  { id: "nubank_mei", nome: "Nubank MEI", pessoa: "mei" },
  { id: "bb_mei", nome: "BB MEI", pessoa: "mei" },
  { id: "picpay_pf", nome: "PicPay Pessoal", pessoa: "fisica" },
] as const;

const CATEGORIAS = [
  "Consulta", "Vacinação", "Cirurgia", "Exames", "Medicamentos", "Insumos", "Prestador", "Marketing",
  "Impostos", "Aluguel", "Água", "Energia", "Internet", "Taxas", "Combustível", "Cigarro", "Pessoal", "Outros"
] as const;

const CATEGORIAS_ORCAMENTO = ["Combustível", "Cigarro", "Marketing", "Insumos", "Pessoal", "Taxas"] as const;

function uid() { return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`; }
function hoje() { return new Date().toISOString().slice(0, 10); }
function ym(d: string) { return String(d || "").slice(0, 7); }
function brl(v: number) { return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v || 0)); }
function n(v: any) { return Number(String(v ?? "0").replace(/\./g, "").replace(",", ".")) || 0; }
function fmtDate(d?: string) { if (!d) return "-"; const [y, m, dd] = d.split("-"); return `${dd}/${m}/${y}`; }
function pessoaDaConta(contaId: string) { return CONTAS.find(c => c.id === contaId)?.pessoa || "mei"; }
function csvEscape(v: any) { return `"${String(v ?? "").replace(/"/g, '""')}"`; }
function monthLabel(ymStr: string) {
  if (!ymStr || ymStr.length < 7) return ymStr;
  const [y, m] = ymStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}
function addMonths(dateStr: string, months: number) {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

type Item = {
  id: string;
  data: string;
  tipo: "entrada" | "saida";
  conta: string;
  pessoa: "mei" | "fisica";
  categoria: string;
  descricao: string;
  metodo: "pix" | "credito" | "debito" | "maquininha" | "dinheiro";
  valor: number;
  valorLiquido: number;
  bruto?: number | null;
  taxa?: number | null;
  status: "pago" | "pendente";
  vencimento?: string;
  parcelaAtual?: number;
  totalParcelas?: number;
  grupoParcela?: string;
  createdAt: string;
};

export default function ControleFinanceiroCompletoPessoalFinal() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);

  const [itens, setItens] = useState<Item[]>([]);
  const [mes, setMes] = useState(hoje().slice(0, 7));
  const [busca, setBusca] = useState("");
  const [fPessoa, setFPessoa] = useState<"todas" | "mei" | "fisica">("todas");
  const [open, setOpen] = useState(false);
  const [gravando, setGravando] = useState(false);

  const [cartaoLimite, setCartaoLimite] = useState<number>(2000);
  const [cartaoFechamento, setCartaoFechamento] = useState<string>("10");
  const [cartaoVencimento, setCartaoVencimento] = useState<string>("20");

  const [orcamentos, setOrcamentos] = useState<Record<string, number>>({
    "Combustível": 0,
    "Cigarro": 0,
    "Marketing": 0,
    "Insumos": 0,
    "Pessoal": 0,
    "Taxas": 0,
  });

  const [metas, setMetas] = useState({
    receitaMes: 0,
    tetoGastoPessoal: 0,
    tetoGastoMEI: 0,
    economiaMes: 0,
  });

  const [form, setForm] = useState<any>({
    data: hoje(), tipo: "saida", conta: "nubank_mei", pessoa: "mei", categoria: "Insumos", descricao: "", valor: "",
    metodo: "pix", bruto: "", taxa: "", status: "pago", vencimento: "", parcelas: "1"
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const p = JSON.parse(raw);
      setItens(Array.isArray(p.itens) ? p.itens : []);
      setCartaoLimite(Number(p.cartaoLimite || 2000));
      setCartaoFechamento(String(p.cartaoFechamento || "10"));
      setCartaoVencimento(String(p.cartaoVencimento || "20"));
      setOrcamentos(p.orcamentos || { "Combustível": 0, "Cigarro": 0, "Marketing": 0, "Insumos": 0, "Pessoal": 0, "Taxas": 0 });
      setMetas(p.metas || { receitaMes: 0, tetoGastoPessoal: 0, tetoGastoMEI: 0, economiaMes: 0 });
    } catch {}
  }, []);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify({ itens, cartaoLimite, cartaoFechamento, cartaoVencimento, orcamentos, metas }));
  }, [itens, cartaoLimite, cartaoFechamento, cartaoVencimento, orcamentos, metas]);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      });
    }
    const standalone = window.matchMedia?.('(display-mode: standalone)')?.matches || (window.navigator as any).standalone === true;
    setIsStandalone(!!standalone);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt as any);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt as any);
    };
  }, []);

  const itensMes = useMemo(() => itens.filter(i => !mes || ym(i.data) === mes), [itens, mes]);

  const lista = useMemo(() => itensMes
    .filter(i => fPessoa === "todas" ? true : i.pessoa === fPessoa)
    .filter(i => !busca ? true : `${i.descricao} ${i.categoria}`.toLowerCase().includes(busca.toLowerCase()))
    .sort((a, b) => `${b.data}${b.createdAt}`.localeCompare(`${a.data}${a.createdAt}`))
  , [itensMes, fPessoa, busca]);

  const resumo = useMemo(() => {
    const entradas = itensMes.filter(i => i.tipo === "entrada").reduce((s, i) => s + Number(i.valorLiquido ?? i.valor), 0);
    const saidas = itensMes.filter(i => i.tipo === "saida").reduce((s, i) => s + Number(i.valorLiquido ?? i.valor), 0);
    const mei = itensMes.filter(i => i.pessoa === "mei").reduce((s, i) => s + (i.tipo === "entrada" ? 1 : -1) * Number(i.valorLiquido ?? i.valor), 0);
    const pf = itensMes.filter(i => i.pessoa === "fisica").reduce((s, i) => s + (i.tipo === "entrada" ? 1 : -1) * Number(i.valorLiquido ?? i.valor), 0);
    const taxasMaq = itensMes.filter(i => i.metodo === "maquininha" && i.tipo === "entrada").reduce((s, i) => s + Number(i.taxa || 0), 0);
    return { entradas, saidas, saldo: entradas - saidas, mei, pf, taxasMaq };
  }, [itensMes]);

  const contasPendentes = useMemo(() => itens
    .filter(i => i.tipo === "saida" && i.status === "pendente")
    .sort((a, b) => String(a.vencimento || a.data).localeCompare(String(b.vencimento || b.data))), [itens]);

  const contasHoje = useMemo(() => {
    const h = hoje();
    return contasPendentes.filter(i => (i.vencimento || i.data) === h);
  }, [contasPendentes]);

  const usoCartaoMes = useMemo(() => itensMes
    .filter(i => i.tipo === "saida" && i.metodo === "credito")
    .reduce((s, i) => s + Number(i.valorLiquido ?? i.valor), 0), [itensMes]);

  const limiteDisponivel = useMemo(() => Math.max(0, Number(cartaoLimite || 0) - usoCartaoMes), [cartaoLimite, usoCartaoMes]);

  const faturaAtual = useMemo(() => {
    const fechamentoDia = Math.min(31, Math.max(1, Number(cartaoFechamento || 10)));
    const [anoRef, mesRef] = (mes || hoje().slice(0, 7)).split("-").map(Number);
    const refDate = new Date(anoRef, (mesRef || 1) - 1, 1);
    const prevDate = new Date(refDate.getFullYear(), refDate.getMonth() - 1, 1);
    return itens.filter(i => {
      if (i.tipo !== "saida" || i.metodo !== "credito") return false;
      const d = new Date(`${i.data}T12:00:00`);
      const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
      const inCycle = (y === prevDate.getFullYear() && m === prevDate.getMonth() + 1 && day > fechamentoDia)
        || (y === refDate.getFullYear() && m === refDate.getMonth() + 1 && day <= fechamentoDia);
      return inCycle;
    }).reduce((s, i) => s + Number(i.valorLiquido ?? i.valor), 0);
  }, [itens, mes, cartaoFechamento]);

  const analiseCategorias = useMemo(() => {
    const saidas = itensMes.filter(i => i.tipo === "saida");
    const totalSaidas = saidas.reduce((s, i) => s + Number(i.valorLiquido ?? i.valor), 0);
    const porCategoria = new Map<string, number>();
    for (const i of saidas) {
      porCategoria.set(i.categoria || "Outros", (porCategoria.get(i.categoria || "Outros") || 0) + Number(i.valorLiquido ?? i.valor));
    }
    const lista = Array.from(porCategoria.entries())
      .map(([categoria, valor]) => ({
        categoria,
        valor,
        perc: totalSaidas > 0 ? (valor / totalSaidas) * 100 : 0,
        orcamento: Number(orcamentos[categoria] || 0),
      }))
      .sort((a, b) => b.valor - a.valor);
    return { totalSaidas, lista, top3: lista.slice(0, 3) };
  }, [itensMes, orcamentos]);

  const comparativoMensal = useMemo(() => {
    const meses = Array.from(new Set(itens.map(i => ym(i.data)))).filter(Boolean).sort();
    const ultimos = meses.slice(-6);
    return ultimos.map(mRef => {
      const base = itens.filter(i => ym(i.data) === mRef);
      const entradas = base.filter(i => i.tipo === "entrada").reduce((s, i) => s + Number(i.valorLiquido ?? i.valor), 0);
      const saidas = base.filter(i => i.tipo === "saida").reduce((s, i) => s + Number(i.valorLiquido ?? i.valor), 0);
      return { mes: mRef, entradas, saidas, saldo: entradas - saidas };
    });
  }, [itens]);

  const fechamentoMensal = useMemo(() => {
    const base = itensMes;
    const entradas = base.filter(i => i.tipo === "entrada");
    const saidas = base.filter(i => i.tipo === "saida");
    const porMetodoEntrada = ["pix", "maquininha", "dinheiro", "debito", "credito"].map(m => ({
      metodo: m,
      valor: entradas.filter(i => i.metodo === m).reduce((s, i) => s + Number(i.valorLiquido ?? i.valor), 0),
    })).filter(x => x.valor > 0);
    const porConta = CONTAS.map(c => {
      const saldoConta = base.filter(i => i.conta === c.id).reduce((s, i) => s + (i.tipo === "entrada" ? 1 : -1) * Number(i.valorLiquido ?? i.valor), 0);
      return { conta: c.nome, pessoa: c.pessoa, saldo: saldoConta };
    });
    return {
      totalEntradas: entradas.reduce((s, i) => s + Number(i.valorLiquido ?? i.valor), 0),
      totalSaidas: saidas.reduce((s, i) => s + Number(i.valorLiquido ?? i.valor), 0),
      saldo: resumo.saldo,
      pendentes: contasPendentes.length,
      topGastos: analiseCategorias.top3,
      porMetodoEntrada,
      porConta,
      taxasMaq: resumo.taxasMaq,
      qtdLancamentos: base.length,
    };
  }, [itensMes, contasPendentes.length, analiseCategorias.top3, resumo.saldo, resumo.taxasMaq]);

  const desempenhoMetas = useMemo(() => {
    const economiaAtual = Math.max(0, resumo.saldo);
    const gastoPessoal = itensMes.filter(i => i.tipo === "saida" && i.pessoa === "fisica").reduce((s, i) => s + Number(i.valorLiquido ?? i.valor), 0);
    const gastoMEI = itensMes.filter(i => i.tipo === "saida" && i.pessoa === "mei").reduce((s, i) => s + Number(i.valorLiquido ?? i.valor), 0);
    return {
      receitaPct: metas.receitaMes > 0 ? (resumo.entradas / metas.receitaMes) * 100 : 0,
      pessoalPct: metas.tetoGastoPessoal > 0 ? (gastoPessoal / metas.tetoGastoPessoal) * 100 : 0,
      meiPct: metas.tetoGastoMEI > 0 ? (gastoMEI / metas.tetoGastoMEI) * 100 : 0,
      economiaPct: metas.economiaMes > 0 ? (economiaAtual / metas.economiaMes) * 100 : 0,
      gastoPessoal,
      gastoMEI,
      economiaAtual,
    };
  }, [itensMes, metas, resumo.entradas, resumo.saldo]);

  const insights = useMemo(() => {
    const msgs: string[] = [];
    if (resumo.saldo < 0) msgs.push("Saldo do mês está negativo.");
    if (contasPendentes.length > 0) msgs.push(`${contasPendentes.length} conta(s) pendente(s) cadastrada(s).`);
    if (usoCartaoMes > cartaoLimite) msgs.push("Você passou do limite definido do cartão.");
    if (analiseCategorias.top3[0]) msgs.push(`Maior gasto: ${analiseCategorias.top3[0].categoria} (${brl(analiseCategorias.top3[0].valor)}).`);
    const cig = analiseCategorias.lista.find(x => x.categoria === "Cigarro");
    const comb = analiseCategorias.lista.find(x => x.categoria === "Combustível");
    if (cig && cig.valor > 0) msgs.push(`Gasto com cigarro: ${brl(cig.valor)}.`);
    if (comb && comb.valor > 0) msgs.push(`Gasto com combustível: ${brl(comb.valor)}.`);
    if (resumo.taxasMaq > 0) msgs.push(`Taxas da maquininha: ${brl(resumo.taxasMaq)}.`);
    if (!msgs.length) msgs.push("Tudo sob controle no mês selecionado ✅");
    return msgs.slice(0, 5);
  }, [resumo, contasPendentes.length, usoCartaoMes, cartaoLimite, analiseCategorias]);

  function resetForm(base: any = {}) {
    setForm({
      data: hoje(), tipo: "saida", conta: "nubank_mei", pessoa: "mei", categoria: "Insumos", descricao: "", valor: "",
      metodo: "pix", bruto: "", taxa: "", status: "pago", vencimento: "", parcelas: "1", ...base
    });
  }

  function atalho(tipo: string) {
    if (tipo === "pix_in") resetForm({ tipo: "entrada", metodo: "pix", conta: "nubank_mei", pessoa: "mei", categoria: "Consulta" });
    if (tipo === "pix_out") resetForm({ tipo: "saida", metodo: "pix", conta: "bb_mei", pessoa: "mei", categoria: "Insumos" });
    if (tipo === "maq") resetForm({ tipo: "entrada", metodo: "maquininha", conta: "maquininha", pessoa: "mei", categoria: "Consulta" });
    if (tipo === "cred") resetForm({ tipo: "saida", metodo: "credito", conta: "picpay_pf", pessoa: "fisica", categoria: "Pessoal", status: "pago" });
    if (tipo === "conta") resetForm({ tipo: "saida", metodo: "pix", conta: "nubank_mei", pessoa: "mei", categoria: "Outros", status: "pendente", vencimento: hoje() });
    setOpen(true);
  }

  function voz() {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return alert("Voz não suportada neste navegador.");
    const rec = new SR();
    rec.lang = "pt-BR";
    rec.onstart = () => setGravando(true);
    rec.onend = () => setGravando(false);
    rec.onerror = () => setGravando(false);
    rec.onresult = (e: any) => setForm((p: any) => ({ ...p, descricao: e.results?.[0]?.[0]?.transcript || p.descricao }));
    rec.start();
  }

  function salvar(e?: React.FormEvent) {
    e?.preventDefault();
    const valorDigitado = Number(n(form.valor).toFixed(2));
    if (!form.data || !form.conta || !form.categoria) return alert("Preencha data, conta e categoria.");
    if (form.metodo !== "maquininha" && valorDigitado <= 0) return alert("Informe um valor.");

    let valor = valorDigitado;
    let valorLiquido = valorDigitado;
    let bruto: number | null = null;
    let taxa: number | null = null;

    if (form.metodo === "maquininha" && form.tipo === "entrada") {
      bruto = Number(n(form.bruto || form.valor).toFixed(2));
      taxa = Number(n(form.taxa).toFixed(2));
      if (bruto <= 0) return alert("Informe o bruto da maquininha.");
      valor = bruto;
      valorLiquido = Number((bruto - taxa).toFixed(2));
      if (valorLiquido < 0) return alert("Taxa não pode ser maior que o bruto.");
    }

    if (form.metodo === "credito" && form.tipo === "saida") {
      const p = Math.max(1, parseInt(String(form.parcelas || "1"), 10) || 1);
      let soma = 0;
      const grupo = uid();
      const novos: Item[] = [];
      for (let i = 0; i < p; i++) {
        let vp = Number((valor / p).toFixed(2));
        if (i === p - 1) vp = Number((valor - soma).toFixed(2));
        soma += vp;
        const dataParcela = addMonths(form.data, i);
        novos.push({
          id: uid(), grupoParcela: grupo, parcelaAtual: i + 1, totalParcelas: p,
          data: dataParcela, tipo: "saida", conta: form.conta, pessoa: form.pessoa || pessoaDaConta(form.conta),
          categoria: form.categoria, descricao: `${form.descricao || form.categoria} (${i + 1}/${p})`, metodo: "credito",
          valor: vp, valorLiquido: vp, bruto: null, taxa: null,
          status: form.status || "pago", vencimento: form.vencimento || "", createdAt: new Date().toISOString()
        });
      }
      setItens(prev => [...novos.reverse(), ...prev]);
      setOpen(false);
      return;
    }

    const item: Item = {
      id: uid(), data: form.data, tipo: form.tipo, conta: form.conta,
      pessoa: form.pessoa || pessoaDaConta(form.conta), categoria: form.categoria,
      descricao: form.descricao || form.categoria, metodo: form.metodo,
      valor, valorLiquido, bruto, taxa, status: form.status || "pago",
      vencimento: form.vencimento || "", createdAt: new Date().toISOString()
    };

    setItens(prev => [item, ...prev]);
    setOpen(false);
  }

  function excluir(id: string) {
    if (!confirm("Excluir lançamento?")) return;
    setItens(prev => prev.filter(i => i.id !== id));
  }

  function baixarConta(id: string) {
    setItens(prev => prev.map(i => i.id === id ? { ...i, status: "pago", data: hoje() } : i));
  }

  function exportarCSV() {
    const cols = ["data", "tipo", "pessoa", "conta", "categoria", "descricao", "metodo", "valor", "valorLiquido", "bruto", "taxa", "status", "vencimento", "parcelaAtual", "totalParcelas"];
    const rows = [cols.join(",")].concat(itens.map(i => cols.map(c => csvEscape((i as any)[c])).join(",")));
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `financeiro-completo-${mes}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  function importarCSV(e: any) {
    const file = e.target.files?.[0]; if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const txt = String(r.result || "").trim();
        if (!txt) return;
        const lines = txt.split(/\r?\n/).filter(Boolean);
        if (lines.length < 2) return alert("CSV vazio.");
        const headers = lines[0].split(",").map((h) => h.replace(/^"|"$/g, ""));
        const novos = lines.slice(1).map((line) => {
          const vals = Array.from(line.matchAll(/("(?:[^"]|"")*"|[^,]+)/g)).map(m => String(m[0] || ""));
          const row: any = {};
          headers.forEach((h, idx) => {
            let v = (vals[idx] ?? "").trim();
            if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1).replace(/""/g, '"');
            row[h] = v;
          });
          return {
            id: uid(),
            data: row.data || hoje(),
            tipo: row.tipo === "entrada" ? "entrada" : "saida",
            conta: row.conta || "nubank_mei",
            pessoa: row.pessoa === "fisica" ? "fisica" : "mei",
            categoria: row.categoria || "Outros",
            descricao: row.descricao || row.categoria || "Importado",
            metodo: ["pix", "credito", "debito", "maquininha", "dinheiro"].includes(row.metodo) ? row.metodo : "pix",
            valor: Number(n(row.valor)),
            valorLiquido: Number(n(row.valorLiquido || row.valor)),
            bruto: row.bruto === "" ? null : Number(n(row.bruto)),
            taxa: row.taxa === "" ? null : Number(n(row.taxa)),
            status: row.status === "pendente" ? "pendente" : "pago",
            vencimento: row.vencimento || "",
            parcelaAtual: row.parcelaAtual ? Number(row.parcelaAtual) : undefined,
            totalParcelas: row.totalParcelas ? Number(row.totalParcelas) : undefined,
            createdAt: new Date().toISOString(),
          } as Item;
        }).filter(x => x.valor > 0);
        if (!novos.length) return alert("Nenhum lançamento válido no CSV.");
        setItens(prev => [...novos, ...prev]);
        alert(`${novos.length} lançamento(s) importado(s).`);
      } catch {
        alert("Erro ao importar CSV.");
      }
    };
    r.readAsText(file);
    e.target.value = "";
  }

  function exportarBackup() {
    const blob = new Blob([JSON.stringify({ itens, cartaoLimite, cartaoFechamento, cartaoVencimento, orcamentos, metas }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `financeiro-backup-${hoje()}.json`; a.click();
    URL.revokeObjectURL(url);
  }

  function importarBackup(e: any) {
    const file = e.target.files?.[0]; if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const p = JSON.parse(String(r.result || "{}"));
        if (Array.isArray(p.itens)) setItens(p.itens);
        if (p.cartaoLimite != null) setCartaoLimite(Number(p.cartaoLimite));
        if (p.cartaoFechamento != null) setCartaoFechamento(String(p.cartaoFechamento));
        if (p.cartaoVencimento != null) setCartaoVencimento(String(p.cartaoVencimento));
        if (p.orcamentos) setOrcamentos(p.orcamentos);
        if (p.metas) setMetas(p.metas);
        alert("Backup restaurado com sucesso.");
      } catch { alert("Arquivo de backup inválido."); }
    };
    r.readAsText(file);
    e.target.value = "";
  }

  function limparTudo() {
    if (!confirm("Isso vai apagar todos os dados locais. Continuar?")) return;
    setItens([]);
    setCartaoLimite(2000);
    setCartaoFechamento("10");
    setCartaoVencimento("20");
    setOrcamentos({ "Combustível": 0, "Cigarro": 0, "Marketing": 0, "Insumos": 0, "Pessoal": 0, "Taxas": 0 });
    setMetas({ receitaMes: 0, tetoGastoPessoal: 0, tetoGastoMEI: 0, economiaMes: 0 });
    alert("Dados locais apagados.");
  }

  async function instalarApp() {
    try {
      if (deferredPrompt) {
        await deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        setDeferredPrompt(null);
        return;
      }
      alert("No Android/Chrome: menu ⋮ > Instalar app.\nNo iPhone/Safari: Compartilhar > Adicionar à Tela de Início.");
    } catch {
      alert("Não foi possível abrir o instalador agora.");
    }
  }

  function exportarFechamentoMensalTXT() {
    const linhas = [
      `FECHAMENTO MENSAL - ${monthLabel(mes)}`,
      `Entradas: ${brl(fechamentoMensal.totalEntradas)}`,
      `Saídas: ${brl(fechamentoMensal.totalSaidas)}`,
      `Saldo: ${brl(fechamentoMensal.saldo)}`,
      `MEI: ${brl(resumo.mei)}`,
      `PF: ${brl(resumo.pf)}`,
      `Pendentes em aberto: ${fechamentoMensal.pendentes}`,
      `Taxas maquininha: ${brl(fechamentoMensal.taxasMaq)}`,
      "",
      "TOP GASTOS:",
      ...fechamentoMensal.topGastos.map((g, idx) => `${idx + 1}. ${g.categoria} - ${brl(g.valor)} (${g.perc.toFixed(1)}%)`),
      "",
      "RECEITAS POR MÉTODO:",
      ...fechamentoMensal.porMetodoEntrada.map((m) => `- ${m.metodo}: ${brl(m.valor)}`),
      "",
      "SALDO POR CONTA:",
      ...fechamentoMensal.porConta.map((c) => `- ${c.conta} (${c.pessoa.toUpperCase()}): ${brl(c.saldo)}`),
    ];
    const blob = new Blob([linhas.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `fechamento-${mes}.txt`; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      <div className="mx-auto w-full max-w-md md:max-w-6xl p-3 md:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-xl md:text-2xl font-bold">Financeiro Completo</h1>
            <p className="text-xs text-slate-600">Pessoal + MEI • rápido no celular • análise de gastos • metas • fechamento mensal</p>
            <div className="flex flex-wrap gap-2 mt-1">
              <Badge variant={isOnline ? "outline" : "destructive"}>{isOnline ? "Online" : "Offline"}</Badge>
              {isStandalone && <Badge>App instalado</Badge>}
            </div>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button className="rounded-full h-11 w-11 p-0"><PlusCircle className="h-5 w-5" /></Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
              <DialogHeader><DialogTitle>Novo lançamento</DialogTitle></DialogHeader>
              <form onSubmit={salvar} className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div><Label>Data</Label><Input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} /></div>
                <div><Label>Tipo</Label><Select value={form.tipo} onValueChange={(v) => setForm({ ...form, tipo: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="entrada">Entrada</SelectItem><SelectItem value="saida">Saída</SelectItem></SelectContent></Select></div>
                <div><Label>Conta</Label><Select value={form.conta} onValueChange={(v) => setForm({ ...form, conta: v, pessoa: pessoaDaConta(v) })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{CONTAS.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent></Select></div>
                <div><Label>Pessoa</Label><Select value={form.pessoa} onValueChange={(v) => setForm({ ...form, pessoa: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="mei">MEI</SelectItem><SelectItem value="fisica">Pessoa Física</SelectItem></SelectContent></Select></div>
                <div><Label>Categoria</Label><Select value={form.categoria} onValueChange={(v) => setForm({ ...form, categoria: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{CATEGORIAS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
                <div><Label>Método</Label><Select value={form.metodo} onValueChange={(v) => setForm({ ...form, metodo: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="pix">PIX</SelectItem><SelectItem value="credito">Crédito</SelectItem><SelectItem value="debito">Débito</SelectItem><SelectItem value="maquininha">Maquininha</SelectItem><SelectItem value="dinheiro">Dinheiro</SelectItem></SelectContent></Select></div>
                <div className="md:col-span-2">
                  <Label>Descrição</Label>
                  <div className="flex gap-2">
                    <Input value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} placeholder="Ex.: combustível, fornecedor, consulta" />
                    <Button type="button" variant={gravando ? "default" : "outline"} size="icon" onClick={voz}><Mic className="h-4 w-4" /></Button>
                  </div>
                </div>
                {form.metodo !== "maquininha" && <div><Label>Valor</Label><Input type="number" step="0.01" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} /></div>}
                {form.metodo === "credito" && form.tipo === "saida" && <div><Label>Parcelas</Label><Input type="number" min="1" step="1" value={form.parcelas || "1"} onChange={(e) => setForm({ ...form, parcelas: e.target.value })} /></div>}
                {form.metodo === "maquininha" && form.tipo === "entrada" && (
                  <>
                    <div><Label>Bruto da maquininha</Label><Input type="number" step="0.01" value={form.bruto} onChange={(e) => setForm({ ...form, bruto: e.target.value, valor: e.target.value })} /></div>
                    <div><Label>Taxa</Label><Input type="number" step="0.01" value={form.taxa} onChange={(e) => setForm({ ...form, taxa: e.target.value })} /></div>
                  </>
                )}
                <div><Label>Status</Label><Select value={form.status || "pago"} onValueChange={(v) => setForm({ ...form, status: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="pago">Pago/Recebido</SelectItem><SelectItem value="pendente">Pendente</SelectItem></SelectContent></Select></div>
                <div><Label>Vencimento (opcional)</Label><Input type="date" value={form.vencimento || ""} onChange={(e) => setForm({ ...form, vencimento: e.target.value })} /></div>
                <div className="md:col-span-2 flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button><Button type="submit">Salvar</Button></div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-8 gap-2">
          <Button variant="outline" className="justify-start" onClick={() => atalho("pix_in")}><ArrowDownCircle className="h-4 w-4 mr-2" /> PIX entrada</Button>
          <Button variant="outline" className="justify-start" onClick={() => atalho("pix_out")}><ArrowUpCircle className="h-4 w-4 mr-2" /> PIX saída</Button>
          <Button variant="outline" className="justify-start" onClick={() => atalho("maq")}><Wallet className="h-4 w-4 mr-2" /> Maquininha</Button>
          <Button variant="outline" className="justify-start" onClick={() => atalho("cred")}><CreditCard className="h-4 w-4 mr-2" /> Cartão</Button>
          <Button variant="outline" className="justify-start" onClick={() => atalho("conta")}><Wallet className="h-4 w-4 mr-2" /> Pendente</Button>
          <Button variant="outline" onClick={exportarCSV}>CSV</Button>
          <label className="inline-flex items-center justify-center gap-2 rounded-md border px-3 py-2 cursor-pointer text-sm bg-white"><Upload className="h-4 w-4" /> Importar CSV<input type="file" accept=".csv,text/csv" className="hidden" onChange={importarCSV} /></label>
          <Button variant="default" onClick={instalarApp}>Instalar app</Button>
        </div>

        {!!contasHoje.length && (
          <Card className="rounded-2xl border-dashed">
            <CardContent className="p-3 text-sm">⚠️ Você tem {contasHoje.length} conta(s) pendente(s) para hoje.</CardContent>
          </Card>
        )}

        <Card className="rounded-2xl border-dashed">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Assistente financeiro (local)</CardTitle></CardHeader>
          <CardContent className="pt-0 space-y-1 text-sm">
            {insights.map((m, idx) => <p key={idx} className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" /> {m}</p>)}
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-slate-500">Entradas</p><p className="font-semibold">{brl(resumo.entradas)}</p></CardContent></Card>
          <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-slate-500">Saídas</p><p className="font-semibold">{brl(resumo.saidas)}</p></CardContent></Card>
          <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-slate-500">Saldo</p><p className={`font-semibold ${resumo.saldo < 0 ? "text-red-600" : "text-emerald-600"}`}>{brl(resumo.saldo)}</p></CardContent></Card>
          <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-slate-500">MEI</p><p className="font-semibold">{brl(resumo.mei)}</p></CardContent></Card>
          <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-slate-500">PF</p><p className="font-semibold">{brl(resumo.pf)}</p></CardContent></Card>
          <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-slate-500">Cartão usado</p><p className={`font-semibold ${usoCartaoMes > cartaoLimite ? "text-red-600" : ""}`}>{brl(usoCartaoMes)}</p></CardContent></Card>
        </div>

        <Tabs defaultValue="dashboard" className="space-y-3">
          <TabsList className="grid grid-cols-3 md:grid-cols-8 w-full">
            <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
            <TabsTrigger value="mov">Mov.</TabsTrigger>
            <TabsTrigger value="filtros">Filtros</TabsTrigger>
            <TabsTrigger value="pendentes">Pendentes</TabsTrigger>
            <TabsTrigger value="analise">Análise</TabsTrigger>
            <TabsTrigger value="metas">Metas</TabsTrigger>
            <TabsTrigger value="fechamento">Fechamento</TabsTrigger>
            <TabsTrigger value="config">Config</TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard" className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Card className="rounded-2xl">
                <CardHeader><CardTitle className="text-base flex items-center gap-2"><BarChart3 className="h-4 w-4" /> Top gastos do mês</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  {!analiseCategorias.lista.length && <p className="text-sm text-slate-500">Sem saídas no mês.</p>}
                  {analiseCategorias.lista.slice(0, 5).map((g) => (
                    <div key={g.categoria} className="space-y-1">
                      <div className="flex items-center justify-between text-sm gap-2">
                        <span className="font-medium">{g.categoria}</span>
                        <span>{brl(g.valor)} • {g.perc.toFixed(1)}%</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded overflow-hidden"><div className="h-full bg-slate-700" style={{ width: `${Math.min(g.perc, 100)}%` }} /></div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card className="rounded-2xl">
                <CardHeader><CardTitle className="text-base">Comparativo dos últimos meses</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {!comparativoMensal.length && <p className="text-sm text-slate-500">Sem histórico suficiente.</p>}
                  {comparativoMensal.map((m) => {
                    const maxRef = Math.max(...comparativoMensal.map(x => Math.max(x.entradas, x.saidas, 1)));
                    return (
                      <div key={m.mes} className="space-y-1">
                        <div className="flex justify-between text-sm"><span className="font-medium">{monthLabel(m.mes)}</span><span className={m.saldo < 0 ? "text-red-600" : "text-emerald-600"}>{brl(m.saldo)}</span></div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-xs"><span className="w-14">Entr.</span><div className="h-2 flex-1 bg-slate-100 rounded overflow-hidden"><div className="h-full bg-slate-700" style={{ width: `${(m.entradas / maxRef) * 100}%` }} /></div><span className="w-20 text-right">{brl(m.entradas)}</span></div>
                          <div className="flex items-center gap-2 text-xs"><span className="w-14">Saíd.</span><div className="h-2 flex-1 bg-slate-100 rounded overflow-hidden"><div className="h-full bg-red-500" style={{ width: `${(m.saidas / maxRef) * 100}%` }} /></div><span className="w-20 text-right">{brl(m.saidas)}</span></div>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="mov">
            <div className="space-y-2">
              {!lista.length && <Card className="rounded-2xl"><CardContent className="p-4 text-sm text-slate-500">Nenhum lançamento no período.</CardContent></Card>}
              {lista.map(i => (
                <Card key={i.id} className="rounded-2xl">
                  <CardContent className="p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap gap-2">
                          <Badge variant={i.tipo === "entrada" ? "default" : "secondary"}>{i.tipo === "entrada" ? "Entrada" : "Saída"}</Badge>
                          <Badge variant="outline">{i.pessoa === "mei" ? "MEI" : "PF"}</Badge>
                          <Badge variant="outline">{i.metodo}</Badge>
                          {i.status === "pendente" && <Badge variant="destructive">Pendente</Badge>}
                        </div>
                        <p className="font-medium mt-2">{i.descricao}</p>
                        <p className="text-xs text-slate-500">{fmtDate(i.data)} • {CONTAS.find(c => c.id === i.conta)?.nome || i.conta} • {i.categoria}</p>
                        {i.metodo === "maquininha" && i.tipo === "entrada" && <p className="text-xs text-slate-500">Bruto {brl(i.bruto || 0)} • Taxa {brl(i.taxa || 0)} • Líquido {brl(i.valorLiquido || i.valor)}</p>}
                        {!!i.vencimento && i.status === "pendente" && <p className="text-xs text-red-600">Vence em {fmtDate(i.vencimento)}</p>}
                      </div>
                      <div className="text-right">
                        <p className={`font-semibold ${i.tipo === "entrada" ? "text-emerald-600" : "text-red-600"}`}>{i.tipo === "entrada" ? "+" : "-"} {brl(i.valorLiquido ?? i.valor)}</p>
                        <div className="flex justify-end gap-1">
                          {i.status === "pendente" && <Button variant="ghost" size="sm" onClick={() => baixarConta(i.id)}>Baixar</Button>}
                          <Button variant="ghost" size="icon" onClick={() => excluir(i.id)}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="filtros">
            <Card className="rounded-2xl"><CardContent className="p-3 grid grid-cols-1 md:grid-cols-3 gap-2">
              <Input placeholder="Buscar por descrição/categoria" value={busca} onChange={(e) => setBusca(e.target.value)} />
              <Select value={fPessoa} onValueChange={(v: any) => setFPessoa(v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todas">Todas</SelectItem><SelectItem value="mei">MEI</SelectItem><SelectItem value="fisica">Pessoa Física</SelectItem></SelectContent></Select>
              <Input type="month" value={mes} onChange={(e) => setMes(e.target.value)} />
            </CardContent></Card>
          </TabsContent>

          <TabsContent value="pendentes">
            <div className="space-y-2">
              {!contasPendentes.length && <Card className="rounded-2xl"><CardContent className="p-4 text-sm text-slate-500">Sem contas pendentes.</CardContent></Card>}
              {contasPendentes.map(i => (
                <Card key={i.id} className="rounded-2xl"><CardContent className="p-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">{i.descricao}</p>
                    <p className="text-xs text-slate-500">Vence {fmtDate(i.vencimento || i.data)} • {i.pessoa === "mei" ? "MEI" : "PF"} • {i.categoria}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-red-600">{brl(i.valorLiquido ?? i.valor)}</p>
                    <div className="flex gap-2 justify-end">
                      <Button size="sm" variant="outline" onClick={() => baixarConta(i.id)}>Baixar</Button>
                      <Button size="sm" variant="ghost" onClick={() => excluir(i.id)}>Excluir</Button>
                    </div>
                  </div>
                </CardContent></Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="analise" className="space-y-3">
            <Card className="rounded-2xl">
              <CardHeader><CardTitle className="text-base">Onde você mais gasta ({monthLabel(mes)})</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {!analiseCategorias.lista.length && <p className="text-sm text-slate-500">Sem saídas no mês selecionado.</p>}
                {analiseCategorias.lista.slice(0, 10).map((item) => {
                  const excedeu = item.orcamento > 0 && item.valor > item.orcamento;
                  return (
                    <div key={item.categoria} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium">{item.categoria}</span>
                          {item.orcamento > 0 && <Badge variant={excedeu ? "destructive" : "outline"}>Orç. {brl(item.orcamento)}</Badge>}
                        </div>
                        <span className={excedeu ? "text-red-600 font-semibold" : "font-medium"}>{brl(item.valor)} • {item.perc.toFixed(1)}%</span>
                      </div>
                      <div className="h-2 w-full rounded bg-slate-100 overflow-hidden"><div className={`h-full ${excedeu ? "bg-red-500" : "bg-slate-700"}`} style={{ width: `${Math.min(item.perc, 100)}%` }} /></div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card className="rounded-2xl">
              <CardHeader><CardTitle className="text-base">Orçamentos por categoria</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {CATEGORIAS_ORCAMENTO.map((cat) => (
                  <div key={cat} className="rounded border p-3 space-y-2">
                    <p className="text-sm font-medium">{cat}</p>
                    <Input type="number" step="0.01" value={orcamentos[cat] ?? 0} onChange={(e) => setOrcamentos(prev => ({ ...prev, [cat]: Number(n(e.target.value)) }))} />
                    <p className="text-xs text-slate-500">Gasto no mês: {brl(analiseCategorias.lista.find(x => x.categoria === cat)?.valor || 0)}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="metas" className="space-y-3">
            <Card className="rounded-2xl">
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><Target className="h-4 w-4" /> Metas mensais</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-2"><Label>Meta de receita do mês</Label><Input type="number" step="0.01" value={metas.receitaMes} onChange={(e) => setMetas(prev => ({ ...prev, receitaMes: Number(n(e.target.value)) }))} /></div>
                <div className="space-y-2"><Label>Meta de economia do mês</Label><Input type="number" step="0.01" value={metas.economiaMes} onChange={(e) => setMetas(prev => ({ ...prev, economiaMes: Number(n(e.target.value)) }))} /></div>
                <div className="space-y-2"><Label>Teto de gasto PF</Label><Input type="number" step="0.01" value={metas.tetoGastoPessoal} onChange={(e) => setMetas(prev => ({ ...prev, tetoGastoPessoal: Number(n(e.target.value)) }))} /></div>
                <div className="space-y-2"><Label>Teto de gasto MEI</Label><Input type="number" step="0.01" value={metas.tetoGastoMEI} onChange={(e) => setMetas(prev => ({ ...prev, tetoGastoMEI: Number(n(e.target.value)) }))} /></div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                { label: "Receita", atual: resumo.entradas, meta: metas.receitaMes, pct: desempenhoMetas.receitaPct },
                { label: "Economia", atual: desempenhoMetas.economiaAtual, meta: metas.economiaMes, pct: desempenhoMetas.economiaPct },
                { label: "Gasto PF", atual: desempenhoMetas.gastoPessoal, meta: metas.tetoGastoPessoal, pct: desempenhoMetas.pessoalPct, invertido: true },
                { label: "Gasto MEI", atual: desempenhoMetas.gastoMEI, meta: metas.tetoGastoMEI, pct: desempenhoMetas.meiPct, invertido: true },
              ].map((m) => {
                const excedeu = !!m.invertido && m.meta > 0 && m.atual > m.meta;
                const ok = !m.invertido && m.meta > 0 ? m.atual >= m.meta : !excedeu;
                return (
                  <Card key={m.label} className="rounded-2xl"><CardContent className="p-3 space-y-2">
                    <div className="flex justify-between text-sm"><span className="font-medium">{m.label}</span><span className={excedeu ? "text-red-600" : ok ? "text-emerald-600" : ""}>{m.meta > 0 ? `${Math.min(m.pct, 999).toFixed(0)}%` : "sem meta"}</span></div>
                    <div className="text-xs text-slate-500">Atual: {brl(m.atual)} {m.meta > 0 ? `• Meta: ${brl(m.meta)}` : ""}</div>
                    {m.meta > 0 && <div className="h-2 bg-slate-100 rounded overflow-hidden"><div className={`h-full ${excedeu ? "bg-red-500" : ok ? "bg-emerald-600" : "bg-slate-700"}`} style={{ width: `${Math.min(m.pct, 100)}%` }} /></div>}
                  </CardContent></Card>
                );
              })}
            </div>
          </TabsContent>

          <TabsContent value="fechamento" className="space-y-3">
            <Card className="rounded-2xl">
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><FileText className="h-4 w-4" /> Fechamento mensal ({monthLabel(mes)})</CardTitle></CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="rounded border p-3"><p className="text-xs text-slate-500">Lançamentos</p><p className="font-semibold">{fechamentoMensal.qtdLancamentos}</p></div>
                  <div className="rounded border p-3"><p className="text-xs text-slate-500">Pendentes</p><p className="font-semibold">{fechamentoMensal.pendentes}</p></div>
                  <div className="rounded border p-3"><p className="text-xs text-slate-500">Taxas maquininha</p><p className="font-semibold">{brl(fechamentoMensal.taxasMaq)}</p></div>
                  <div className="rounded border p-3"><p className="text-xs text-slate-500">Fatura (ciclo)</p><p className="font-semibold">{brl(faturaAtual)}</p></div>
                </div>

                <div>
                  <p className="font-medium mb-2">Top gastos</p>
                  <div className="space-y-1">
                    {!fechamentoMensal.topGastos.length && <p className="text-slate-500">Sem gastos no mês.</p>}
                    {fechamentoMensal.topGastos.map((g, idx) => (
                      <div key={g.categoria} className="flex justify-between gap-2"><span>{idx + 1}. {g.categoria}</span><span>{brl(g.valor)} • {g.perc.toFixed(1)}%</span></div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <p className="font-medium mb-2">Receitas por método</p>
                    <div className="space-y-1">{fechamentoMensal.porMetodoEntrada.map((m) => <div key={m.metodo} className="flex justify-between"><span>{m.metodo}</span><span>{brl(m.valor)}</span></div>)}</div>
                  </div>
                  <div>
                    <p className="font-medium mb-2">Saldo por conta</p>
                    <div className="space-y-1">{fechamentoMensal.porConta.map((c) => <div key={c.conta} className="flex justify-between"><span>{c.conta} ({c.pessoa.toUpperCase()})</span><span>{brl(c.saldo)}</span></div>)}</div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={exportarFechamentoMensalTXT}><Download className="h-4 w-4 mr-2" /> Exportar fechamento (.txt)</Button>
                  <Button variant="outline" onClick={exportarCSV}><Download className="h-4 w-4 mr-2" /> Exportar CSV geral</Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="config" className="space-y-3">
            <Card className="rounded-2xl">
              <CardHeader><CardTitle className="text-base">Cartão + Backup + Dados</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <div><Label>Limite do cartão</Label><Input type="number" step="0.01" value={cartaoLimite} onChange={(e) => setCartaoLimite(Number(n(e.target.value)))} /></div>
                  <div><Label>Fechamento</Label><Input type="number" min="1" max="31" value={cartaoFechamento} onChange={(e) => setCartaoFechamento(e.target.value)} /></div>
                  <div><Label>Vencimento</Label><Input type="number" min="1" max="31" value={cartaoVencimento} onChange={(e) => setCartaoVencimento(e.target.value)} /></div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                  <div className="rounded border p-3"><p className="text-xs text-slate-500">Limite</p><p className="font-semibold">{brl(cartaoLimite)}</p></div>
                  <div className="rounded border p-3"><p className="text-xs text-slate-500">Usado (mês)</p><p className="font-semibold">{brl(usoCartaoMes)}</p></div>
                  <div className="rounded border p-3"><p className="text-xs text-slate-500">Disponível</p><p className={`font-semibold ${limiteDisponivel <= 0 ? "text-red-600" : "text-emerald-600"}`}>{brl(limiteDisponivel)}</p></div>
                  <div className="rounded border p-3"><p className="text-xs text-slate-500">Fatura (ciclo)</p><p className="font-semibold">{brl(faturaAtual)}</p></div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={exportarBackup}><Download className="h-4 w-4 mr-2" /> Exportar backup</Button>
                  <label className="inline-flex items-center gap-2 rounded-md border px-3 py-2 cursor-pointer text-sm bg-white"><Upload className="h-4 w-4" /> Restaurar backup<input type="file" accept=".json,application/json" className="hidden" onChange={importarBackup} /></label>
                  <Button variant="destructive" onClick={limparTudo}><RotateCcw className="h-4 w-4 mr-2" /> Limpar dados</Button>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl">
              <CardHeader><CardTitle className="text-base">Guia rápido</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p><b>1.</b> Use os atalhos do topo para registrar rápido.</p>
                <p><b>2.</b> Maquininha: informe bruto + taxa para calcular o líquido real.</p>
                <p><b>3.</b> Cartão: use parcelas para distribuir automaticamente nos próximos meses.</p>
                <p><b>4.</b> Pendentes: lance contas com vencimento e baixe quando pagar.</p>
                <p><b>5.</b> Análise: veja onde está gastando mais (cigarro, combustível etc.).</p>
                <p><b>6.</b> Metas: defina teto de gastos e metas de receita/economia.</p>
                <p><b>7.</b> Fechamento: exporte resumo mensal para controle e contador.</p>
                <p><b>8.</b> Faça backup JSON regularmente (principalmente antes de trocar de celular).</p>
                <p><b>9.</b> Para instalar no celular: use o botão <b>Instalar app</b> (ou menu do navegador &gt; Instalar / Adicionar à Tela de Início).</p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

