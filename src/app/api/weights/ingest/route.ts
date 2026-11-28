import { parseWeightIngest, weightIngestSource } from "@/lib/weight-ingest";
import { authenticateApiToken } from "@/server/api-tokens";
import { logWeighIn } from "@/server/weigh-in";

export async function POST(request: Request) {
  const userId = await authenticateApiToken(request.headers.get("authorization"), "weight_ingest");
  if (!userId) {
    return Response.json(
      {
        error: "Non autenticato",
        message: "Il token non è valido. Creane uno nuovo in Bilancia, Profilo, Impostazioni, Home Assistant.",
      },
      { status: 401 },
    );
  }

  const body = parseWeightIngest(await request.json().catch(() => null));
  if (!body.ok) return Response.json({ error: "Richiesta non valida", message: body.message }, { status: 400 });

  try {
    const { weightKg, measuredAt, measuredOn } = body.value;
    return Response.json(
      await logWeighIn(
        userId,
        { weightKg, measuredOn },
        { source: weightIngestSource, measuredAt, firstOfDayOnly: true },
      ),
    );
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Errore", message: "Bilancia non risponde. Riprova tra poco." }, { status: 500 });
  }
}
