import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Check, Pencil, Plus, Search, ShoppingCart, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { MesNavegador } from "@/components/pessoal/mes-navegador";
import { LancamentoForm } from "@/components/pessoal/lancamento-form";
import { GastoAosPoucosForm } from "@/components/pessoal/gasto-aos-poucos-form";
import { ProximoPasso } from "@/components/proximo-passo";
import {
  usePessoal, brl, chaveMes, formatarData, hojeISO, linhasDoMes, rendaDoMes,
  LancamentoPessoal, LinhaMes as Linha,
} from "@/lib/pessoal-store";

export const Route = createFileRoute("/pessoal/movimentacoes")({
  component: Movimentacoes,
});

type Filtro = "todos" | "a-pagar" | "pagos" | "entradas";

function Movimentacoes() {
  const {
    lancamentos, contasFixas, rendas, dividas, categorias, carregando,
    updateLancamento, removeLancamento, pagarContaFixa,
  } = usePessoal();
  const hoje = new Date();
  const [ano, setAno] = useState(hoje.getFullYear());
  const [mes, setMes] = useState(hoje.getMonth() + 1);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busca, setBusca] = useState("");
  const [form, setForm] = useState<{ aberto: boolean; editando?: LancamentoPessoal }>({ aberto: false });
  // Linha do previsto de uma conta paga aos poucos em que se vai lançar uma compra.
  const [gastoEm, setGastoEm] = useState<Linha | null>(null);

  const chave = chaveMes(ano, mes);
  const hojeStr = hojeISO();

  const linhas = useMemo(
    () => linhasDoMes({ lancamentos, contasFixas, dividas }, ano, mes),
    [lancamentos, contasFixas, dividas, ano, mes],
  );

  const resumo = useMemo(() => {
    const renda = rendaDoMes(rendas, ano, mes);
    let entradas = 0, gasto = 0, aPagar = 0;
    for (const l of linhas) {
      if (l.tipo === "Receita") entradas += l.valor;
      else if (l.status === "Pago") gasto += l.valor;
      else aPagar += l.valor;
    }
    return { renda, entradas, gasto, aPagar, saldo: renda + entradas - gasto - aPagar };
  }, [rendas, linhas, ano, mes]);

  // Contas de meses anteriores que ficaram sem pagar.
  const atrasadas = useMemo(() => {
    const inicioMes = `${chave}-01`;
    const lista = lancamentos.filter(
      (l) => l.tipo === "Despesa" && l.status === "Pendente" && l.data < inicioMes && l.data < hojeStr,
    );
    return { qtd: lista.length, total: lista.reduce((s, l) => s + l.valor, 0) };
  }, [lancamentos, chave, hojeStr]);

  const termo = busca.trim().toLowerCase();
  const visiveis = linhas.filter((l) => {
    // O detalhe entra na busca: "mercado" acha as compras feitas dentro de "Mercado".
    if (termo && !`${l.descricao} ${l.detalhe ?? ""}`.toLowerCase().includes(termo)) return false;
    if (filtro === "a-pagar") return l.tipo === "Despesa" && l.status === "Pendente";
    if (filtro === "pagos") return l.tipo === "Despesa" && l.status === "Pago" && !l.previsto;
    if (filtro === "entradas") return l.tipo === "Receita";
    return true;
  });

  const nomeCategoria = (id?: string) => categorias.find((c) => c.id === id)?.nome;

  const marcarPago = async (l: Linha) => {
    const ok = l.contaFixa
      ? await pagarContaFixa(l.contaFixa, ano, mes)
      : !!l.lancamento && (await updateLancamento(l.lancamento.id, { status: "Pago" }));
    if (ok) toast.success(l.tipo === "Receita" ? "Marcado como recebido." : "Marcado como pago.");
  };

  const desfazer = async (l: Linha) => {
    if (!l.lancamento) return;
    // Conta fixa paga é um lançamento criado ao pagar; desfazer apaga e ela volta a "a pagar".
    if (l.lancamento.contaFixaId) await removeLancamento(l.lancamento.id);
    else await updateLancamento(l.lancamento.id, { status: "Pendente" });
  };

  // Só lançamentos avulsos são excluídos aqui: parcelas saem junto com a dívida e conta fixa paga
  // volta a "a pagar" pelo Desfazer.
  const excluir = async (l: LancamentoPessoal) => {
    if (!confirm(`Excluir o lançamento "${l.descricao}"?`)) return;
    await removeLancamento(l.id);
  };

  // Compra de uma conta paga aos poucos: apagar devolve o valor para o que falta gastar.
  const excluirCompra = async (l: LancamentoPessoal) => {
    const conta = contasFixas.find((c) => c.id === l.contaFixaId)?.descricao;
    if (!confirm(`Excluir a compra "${l.descricao}" (${brl(l.valor)})?${conta ? ` O valor volta para o que falta gastar em ${conta}.` : ""}`)) return;
    await removeLancamento(l.id);
  };

  const dataPadrao = chave === hojeStr.slice(0, 7) ? hojeStr : `${chave}-01`;

  // Mesmos botões na tabela (computador) e nos cartões (celular).
  const acoes = (l: Linha) => l.previsto ? (
    <div className="flex justify-end gap-1">
      <Button size="sm" variant="outline" className="h-8" onClick={() => setGastoEm(l)}>
        <ShoppingCart className="h-4 w-4" /> Lançar gasto
      </Button>
    </div>
  ) : (
    <div className="flex justify-end gap-1">
      {l.lancamento?.parcial ? (
        <Button size="icon" variant="ghost" className="h-8 w-8 text-red-500" title="Excluir compra" aria-label="Excluir compra"
          onClick={() => excluirCompra(l.lancamento!)}>
          <Trash2 className="h-4 w-4" />
        </Button>
      ) : l.status === "Pendente" ? (
        <Button size="sm" variant="outline" className="h-8" onClick={() => marcarPago(l)}>
          <Check className="h-4 w-4" /> {l.tipo === "Receita" ? "Recebi" : "Paguei"}
        </Button>
      ) : (
        <Button size="icon" variant="ghost" className="h-8 w-8" title="Desfazer pagamento" aria-label="Desfazer pagamento"
          onClick={() => desfazer(l)}>
          <Undo2 className="h-4 w-4" />
        </Button>
      )}
      {l.lancamento && (
        <Button size="icon" variant="ghost" className="h-8 w-8" title="Editar" aria-label="Editar"
          onClick={() => setForm({ aberto: true, editando: l.lancamento })}>
          <Pencil className="h-4 w-4" />
        </Button>
      )}
      {l.origem === "lancamento" && l.lancamento && (
        <Button size="icon" variant="ghost" className="h-8 w-8 text-red-500" title="Excluir" aria-label="Excluir"
          onClick={() => excluir(l.lancamento!)}>
          <Trash2 className="h-4 w-4" />
        </Button>
      )}
    </div>
  );

  // Quanto do previsto de uma conta aos poucos já foi gasto (vermelho quando passa).
  const barra = (l: Linha) => {
    if (!l.previsto) return null;
    const { valor, gasto } = l.previsto;
    const pct = valor > 0 ? Math.min((gasto / valor) * 100, 100) : 0;
    return (
      <div className="mt-1.5 h-1.5 w-full max-w-56 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className={`h-full rounded-full ${gasto > valor + 0.004 ? "bg-red-500" : "bg-primary"}`} style={{ width: `${pct}%` }} />
      </div>
    );
  };

  const situacao = (l: Linha) => {
    if (l.previsto) {
      const { valor, gasto, mesFechado } = l.previsto;
      if (gasto > valor + 0.004) return <Badge variant="destructive">Passou do previsto</Badge>;
      if (l.status === "Pendente") return <Badge variant="secondary">Falta gastar</Badge>;
      if (mesFechado && gasto < valor) return <Badge variant="outline">Mês fechado</Badge>;
      return <Badge className="bg-emerald-600 hover:bg-emerald-600">Completo</Badge>;
    }
    if (l.tipo === "Receita") {
      return l.status === "Pago"
        ? <Badge className="bg-emerald-600 hover:bg-emerald-600">Recebido</Badge>
        : <Badge variant="secondary">A receber</Badge>;
    }
    if (l.status === "Pago") return <Badge className="bg-emerald-600 hover:bg-emerald-600">Pago</Badge>;
    if (l.data < hojeStr) return <Badge variant="destructive">Vencida</Badge>;
    return <Badge variant="secondary">A pagar</Badge>;
  };

  const cards = [
    { titulo: "Renda do mês", valor: resumo.renda + resumo.entradas, cor: "text-emerald-600",
      dica: resumo.entradas > 0 ? `${brl(resumo.renda)} de rendas + ${brl(resumo.entradas)} de outras entradas` : "Rendas cadastradas em Rendas e contas fixas" },
    { titulo: "Já gastei", valor: resumo.gasto, cor: "text-red-500", dica: "Saídas marcadas como pagas" },
    { titulo: "Falta pagar", valor: resumo.aPagar, cor: "text-amber-600", dica: "Contas, parcelas e lançamentos a pagar" },
    { titulo: "Sobra prevista", valor: resumo.saldo, cor: resumo.saldo >= 0 ? "text-primary" : "text-red-500",
      dica: "Renda − já gastei − falta pagar" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MesNavegador ano={ano} mes={mes} onChange={(y, m) => { setAno(y); setMes(m); }} />
        <Button onClick={() => setForm({ aberto: true })}>
          <Plus className="h-4 w-4" /> Novo lançamento
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.titulo} className="border-border/60">
            <CardHeader className="p-4 pb-1 sm:p-6 sm:pb-2">
              <CardDescription>{c.titulo}</CardDescription>
              <CardTitle className={`text-lg tabular-nums sm:text-2xl ${c.cor}`}>{brl(c.valor)}</CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4 text-xs text-muted-foreground sm:px-6 sm:pb-6">{c.dica}</CardContent>
          </Card>
        ))}
      </div>

      {atrasadas.qtd > 0 && (
        <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {atrasadas.qtd === 1 ? "1 conta de meses anteriores ficou" : `${atrasadas.qtd} contas de meses anteriores ficaram`}{" "}
          sem pagar, somando {brl(atrasadas.total)}. Volte o mês para vê-las.
        </div>
      )}

      <Card className="border-border/60">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Movimentações do mês</CardTitle>
            <CardDescription>Tudo o que entra e sai no mês, incluindo contas fixas e parcelas de dívidas</CardDescription>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <div className="relative sm:w-52">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar..." className="h-9 pl-9" />
            </div>
            <Tabs value={filtro} onValueChange={(v) => setFiltro(v as Filtro)}>
              <TabsList className="grid w-full grid-cols-4 sm:inline-flex sm:w-auto">
                <TabsTrigger value="todos">Todos</TabsTrigger>
                <TabsTrigger value="a-pagar">A pagar</TabsTrigger>
                <TabsTrigger value="pagos">Pagos</TabsTrigger>
                <TabsTrigger value="entradas">Entradas</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>
        <CardContent>
          {carregando ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Carregando...</p>
          ) : visiveis.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {termo ? "Nada encontrado com essa busca." : "Nada por aqui neste mês. Clique em \"Novo lançamento\" para registrar um gasto ou uma entrada."}
            </p>
          ) : (
            <>
              {/* Celular: um cartão por linha, com a situação e os botões sempre à vista. */}
              <div className="divide-y divide-border/60 md:hidden">
                {visiveis.map((l) => (
                  <div key={l.chave} className="flex items-start gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium leading-snug">{l.descricao}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatarData(l.data)}
                        {l.detalhe ? ` · ${l.detalhe}` : ""}
                        {nomeCategoria(l.categoriaId) ? ` · ${nomeCategoria(l.categoriaId)}` : ""}
                      </p>
                      {barra(l)}
                      <div className="mt-1.5">{situacao(l)}</div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className={`font-semibold tabular-nums ${l.tipo === "Receita" ? "text-emerald-600" : ""}`}>
                        {l.tipo === "Receita" ? "+ " : ""}{brl(l.valor)}
                      </span>
                      {acoes(l)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-28">Data</TableHead>
                      <TableHead>Descrição</TableHead>
                      <TableHead>Categoria</TableHead>
                      <TableHead className="text-right">Valor</TableHead>
                      <TableHead className="w-28">Situação</TableHead>
                      <TableHead className="w-32 text-right" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visiveis.map((l) => (
                      <TableRow key={l.chave}>
                        <TableCell className="tabular-nums">{formatarData(l.data)}</TableCell>
                        <TableCell>
                          <div className="font-medium">{l.descricao}</div>
                          {l.detalhe && <div className="text-xs text-muted-foreground">{l.detalhe}</div>}
                          {barra(l)}
                        </TableCell>
                        <TableCell className="text-muted-foreground">{nomeCategoria(l.categoriaId) ?? "—"}</TableCell>
                        <TableCell className={`text-right tabular-nums ${l.tipo === "Receita" ? "text-emerald-600" : ""}`}>
                          {l.tipo === "Receita" ? "+ " : ""}{brl(l.valor)}
                        </TableCell>
                        <TableCell>{situacao(l)}</TableCell>
                        <TableCell className="text-right">{acoes(l)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <ProximoPasso para="/pessoal/resultado" titulo="Resultado do ano"
        texto="Veja quanto entrou, quanto saiu e quanto sobrou em cada mês." />

      <Dialog open={form.aberto} onOpenChange={(v) => { if (!v) setForm({ aberto: false }); }}>
        {form.aberto && (
          <LancamentoForm
            editando={form.editando}
            dataPadrao={dataPadrao}
            onConcluir={() => setForm({ aberto: false })}
          />
        )}
      </Dialog>

      <Dialog open={!!gastoEm} onOpenChange={(v) => { if (!v) setGastoEm(null); }}>
        {gastoEm?.contaFixa && gastoEm.previsto && (
          <GastoAosPoucosForm
            conta={gastoEm.contaFixa}
            ano={ano}
            mes={mes}
            gasto={gastoEm.previsto.gasto}
            dataPadrao={dataPadrao}
            onConcluir={() => setGastoEm(null)}
          />
        )}
      </Dialog>
    </div>
  );
}
