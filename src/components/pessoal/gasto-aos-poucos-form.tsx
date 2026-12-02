import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { usePessoal, brl, chaveMes, dataNoMes, ContaFixa } from "@/lib/pessoal-store";

type Props = {
  conta: ContaFixa;
  ano: number;
  mes: number;
  /** Quanto já foi gasto desta conta no mês. */
  gasto: number;
  dataPadrao: string;
  onConcluir: () => void;
};

/** Lança uma compra de uma conta fixa paga aos poucos (ex.: mercado), parte do valor ou o que falta. */
export function GastoAosPoucosForm({ conta, ano, mes, gasto, dataPadrao, onConcluir }: Props) {
  const { lancarGastoContaFixa } = usePessoal();
  const falta = Math.max(Math.round((conta.valor - gasto) * 100) / 100, 0);
  const [forma, setForma] = useState<"parte" | "total">("parte");
  const [oQue, setOQue] = useState("");
  const [valor, setValor] = useState("");
  const [data, setData] = useState(dataPadrao);
  const [salvando, setSalvando] = useState(false);

  // A compra entra no previsto deste mês, então a data fica dentro dele.
  const primeiroDia = `${chaveMes(ano, mes)}-01`;
  const ultimoDia = dataNoMes(ano, mes, 31);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = forma === "total" ? falta : Number(valor);
    if (!Number.isFinite(v) || v <= 0) { toast.error("Informe quanto foi gasto."); return; }
    if (!data || data < primeiroDia || data > ultimoDia) { toast.error("A data precisa ser deste mês."); return; }
    setSalvando(true);
    const ok = await lancarGastoContaFixa(conta, ano, mes, { data, descricao: oQue, valor: v });
    setSalvando(false);
    if (ok) {
      const resta = Math.max(falta - v, 0);
      toast.success(resta > 0 ? `Gasto lançado. Ainda dá para gastar ${brl(resta)}.` : "Gasto lançado. O previsto do mês foi todo usado.");
      onConcluir();
    }
  };

  const passou = gasto - conta.valor;

  return (
    <DialogContent className="sm:max-w-md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <DialogHeader>
          <DialogTitle>Lançar gasto em {conta.descricao}</DialogTitle>
          <DialogDescription>
            Previsto {brl(conta.valor)} · já gastei {brl(gasto)} ·{" "}
            {passou > 0 ? `passou ${brl(passou)} do previsto` : `falta ${brl(falta)}`}
          </DialogDescription>
        </DialogHeader>

        <Tabs value={forma} onValueChange={(v) => setForma(v as "parte" | "total")}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="parte">Parte do valor</TabsTrigger>
            <TabsTrigger value="total" disabled={falta <= 0}>Valor total</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="space-y-1.5">
          <Label htmlFor="g-oque">O que foi comprado</Label>
          <Input id="g-oque" value={oQue} onChange={(e) => setOQue(e.target.value)} autoFocus
            placeholder="Ex.: Feira, carne e arroz" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="g-valor">Valor (R$)</Label>
            {forma === "total" ? (
              <p id="g-valor" className="flex h-9 items-center rounded-md border border-input bg-muted/50 px-3 text-sm font-semibold tabular-nums">
                {brl(falta)}
              </p>
            ) : (
              <Input id="g-valor" type="number" inputMode="decimal" min="0.01" step="0.01" required
                value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" />
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-data">Data</Label>
            <Input id="g-data" type="date" required min={primeiroDia} max={ultimoDia}
              value={data} onChange={(e) => setData(e.target.value)} />
          </div>
        </div>
        {forma === "total" && (
          <p className="text-xs text-muted-foreground">
            Lança o que falta para completar o previsto do mês. Depois disso, se gastar mais, use "Parte do valor".
          </p>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onConcluir} disabled={salvando}>Cancelar</Button>
          <Button type="submit" disabled={salvando}>{salvando ? "Salvando..." : "Lançar gasto"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
