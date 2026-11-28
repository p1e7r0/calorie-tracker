"use client";

import { KeyRoundIcon, TrashIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createWeightIngestToken, revokeWeightIngestToken } from "@/app/actions/weight-ingest-token";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { CopyField } from "./copy-field";

const dateFormatter = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric" });

export function HomeAssistantSettings({
  endpointUrl,
  tokenCreatedAt,
  tokenLastUsedAt,
}: {
  endpointUrl: string;
  tokenCreatedAt: string | null;
  tokenLastUsedAt: string | null;
}) {
  const [token, setToken] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function createToken() {
    startTransition(async () => {
      const result = await createWeightIngestToken();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setToken(result.data.token);
    });
  }

  function revokeToken() {
    startTransition(async () => {
      const result = await revokeWeightIngestToken();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setToken(null);
      toast.success("Token revocato");
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Home Assistant manda a Bilancia il peso letto dalla bilancia smart: conta la prima pesata del giorno.
      </p>
      <CopyField label="URL" value={endpointUrl} />
      {token ? (
        <div className="flex flex-col gap-3 rounded-2xl bg-muted/60 p-3">
          <CopyField label="Token" value={token} />
          <p className="text-xs text-muted-foreground">
            Il token si vede solo adesso: copialo in Home Assistant prima di uscire da questa pagina.
          </p>
        </div>
      ) : null}
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li>
          In <code>secrets.yaml</code> salva l&apos;intestazione completa: «Bearer » seguito dal token.
        </li>
        <li>
          Crea un <code>rest_command</code> con metodo POST su questo URL, intestazione Authorization presa dal segreto e
          corpo JSON con weightKg, measuredAt (data ISO con fuso orario) e source uguale a «ha-xiaomi-scale».
        </li>
        <li>Chiama il comando da un&apos;automazione quando il sensore del peso cambia.</li>
      </ol>
      <p className="text-sm text-muted-foreground">
        Il token permette solo di registrare il peso. Non serve ad altro e puoi revocarlo quando vuoi.
      </p>
      {tokenCreatedAt && !token ? (
        <p className="text-sm text-muted-foreground">
          Token creato il {dateFormatter.format(new Date(tokenCreatedAt))}
          {tokenLastUsedAt ? `, usato l'ultima volta il ${dateFormatter.format(new Date(tokenLastUsedAt))}` : ", mai usato"}.
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant={tokenCreatedAt ? "outline" : "default"}
          className={tokenCreatedAt ? undefined : "col-span-2"}
          disabled={isPending}
          onClick={createToken}
        >
          {isPending ? <Spinner /> : <KeyRoundIcon />}
          {tokenCreatedAt ? "Rigenera" : "Crea token"}
        </Button>
        {tokenCreatedAt ? (
          <Button type="button" variant="outline" disabled={isPending} onClick={revokeToken}>
            <TrashIcon />
            Revoca
          </Button>
        ) : null}
      </div>
    </div>
  );
}
