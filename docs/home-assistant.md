# Peso da Home Assistant

Home Assistant manda a Bilancia il peso letto da una Xiaomi Mi Body Composition Scale 2 (integrazione Xiaomi BLE). Bilancia registra la prima pesata del giorno e ignora le successive.

## Endpoint

`POST /api/weights/ingest` con `Authorization: Bearer <token>` e corpo JSON:

```json
{ "weightKg": 80.05, "measuredAt": "2026-11-28T07:15:00+01:00", "source": "ha-xiaomi-scale" }
```

- Il token si crea in Profilo › Impostazioni › Home Assistant: si vede una volta sola, vale solo per questo endpoint e si revoca dalla stessa sezione.
- `measuredAt` è una data ISO 8601 con fuso orario; il giorno della misura è quello di `Europe/Rome`.
- Risposta 200: `{ logged, skipped, measurementId, day, weightKg, trend }`. Con `logged: false`, `skipped` dice perché: `same_instant` (stesso `measuredAt` già ricevuto), `same_weight` (stesso peso già registrato quel giorno), `already_weighed` (la bilancia ha già una pesata quel giorno).
- Risposta 400 con `message` se il peso è fuori da 25-400 kg, la data non è valida o è nel futuro, o `source` è diverso; 401 se il token manca o non è valido.

## Prova a mano

```bash
curl -i -X POST https://bilancia-cyan.vercel.app/api/weights/ingest \
  -H "Authorization: Bearer $BILANCIA_WEIGHT_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"weightKg\": 80.05, \"measuredAt\": \"$(date -Iseconds)\", \"source\": \"ha-xiaomi-scale\"}"
```

## Configurazione di Home Assistant

`secrets.yaml`:

```yaml
bilancia_weight_authorization: "Bearer blc_INCOLLA_QUI_IL_TOKEN"
```

`configuration.yaml`:

```yaml
rest_command:
  bilancia_registra_peso:
    url: "https://bilancia-cyan.vercel.app/api/weights/ingest"
    method: post
    timeout: 30
    content_type: "application/json"
    headers:
      authorization: !secret bilancia_weight_authorization
    payload: >-
      {"weightKg": {{ weight_kg | float }}, "measuredAt": "{{ measured_at }}", "source": "ha-xiaomi-scale"}

input_number:
  bilancia_peso_minimo:
    name: "Bilancia: peso minimo accettato"
    min: 25
    max: 400
    step: 0.5
    initial: 70
    unit_of_measurement: kg
    mode: box
  bilancia_peso_massimo:
    name: "Bilancia: peso massimo accettato"
    min: 25
    max: 400
    step: 0.5
    initial: 90
    unit_of_measurement: kg
    mode: box
```

Togli `initial` dopo il primo avvio se vuoi che i valori cambiati dall'interfaccia sopravvivano al riavvio.

`automations.yaml`:

```yaml
- id: bilancia_registra_peso
  alias: "Bilancia: registra il peso"
  description: "Manda a Bilancia l'ultima lettura stabile della bilancia, se è nel mio intervallo di peso."
  mode: restart
  triggers:
    - trigger: state
      entity_id: binary_sensor.ufficio_mi_body_composition_scale_1e7e_stabilized
      from: "off"
      to: "on"
    - trigger: state
      entity_id: sensor.ufficio_mi_body_composition_scale_1e7e_peso
      not_from:
        - unknown
        - unavailable
      not_to:
        - unknown
        - unavailable
  conditions:
    - condition: template
      value_template: "{{ trigger.from_state is not none and trigger.to_state is not none }}"
  actions:
    - variables:
        misurato_alle: "{{ trigger.to_state.last_changed.isoformat() }}"
    - delay:
        seconds: 45
    - variables:
        peso: "{{ states('sensor.ufficio_mi_body_composition_scale_1e7e_peso') | float(0) }}"
    - condition: template
      value_template: >-
        {% set lettura = states.sensor.ufficio_mi_body_composition_scale_1e7e_peso %}
        {{ lettura is not none
           and (now() - (lettura.last_reported or lettura.last_changed)).total_seconds() < 120
           and states('input_number.bilancia_peso_minimo') | float(0) <= peso
           <= states('input_number.bilancia_peso_massimo') | float(0) }}
    - action: rest_command.bilancia_registra_peso
      data:
        weight_kg: "{{ peso }}"
        measured_at: "{{ misurato_alle }}"
      response_variable: risposta
      continue_on_error: true
    - if:
        - condition: template
          value_template: "{{ risposta is not defined or risposta.status != 200 }}"
      then:
        - action: persistent_notification.create
          data:
            notification_id: bilancia_registra_peso
            title: "Bilancia: peso non registrato"
            message: >-
              Pesata di {{ peso }} kg delle {{ misurato_alle }} non registrata.
              {% if risposta is defined %}Risposta HTTP {{ risposta.status }}: {{ risposta.content }}{% else %}Bilancia non ha risposto.{% endif %}
```

Come funziona:

- Parte quando «Stabilized» passa da `off` a `on` oppure quando «Peso» cambia valore. Il primo innesco copre due pesate consecutive con lo stesso identico valore e la prima pesata dopo che «Peso» è stato `unknown`; il secondo copre il caso in cui «Stabilized» non si comporti così.
- Ogni innesco fa ripartire l'attesa di 45 secondi (`mode: restart`): la bilancia trasmette più letture per pesata e parte un solo invio, con l'ultimo valore di «Peso».
- `measuredAt` è l'istante dell'ultimo innesco, cioè dell'ultimo cambio di stato.
- `from: "off"`, `not_from`, `not_to` e la prima condizione scartano i passaggi da o verso `unknown` e `unavailable` e lo stato ripristinato al riavvio di Home Assistant.
- Dopo l'attesa l'invio parte solo se «Peso» è stato trasmesso negli ultimi due minuti (`last_reported`, da Home Assistant 2024.3) ed è nell'intervallo tra i due `input_number`, che esclude le pesate di altre persone e gli oggetti appoggiati.
- «Weight non-stabilized», «Impedenza» e «Intensità del segnale» non servono.
