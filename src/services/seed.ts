import { getMeta, setMeta, putOrder } from "./mockApi";
import type { Order } from "@/types/domain";

const NOW = () => new Date().toISOString();

function buildDemoOrder(overrides: Partial<Order>): Order {
  return {
    id: crypto.randomUUID(),
    code: "CAR-2026-000042",
    createdAt: NOW(),
    createdBy: "Mauricio",
    status: "aguardando_cadastro_lacres",
    data: new Date().toISOString().slice(0, 10),
    placa: "DEF4G56",
    destino: "Curitiba/PR",
    transportadora: "TransLog",
    tanque: "1201",
    produtoCodigo: "VB1400",
    produtoDescricao: "Verniz base água",
    lote: "VB250521",
    volumeProgramado: 29800,
    observacoes: "",
    expectedSeals: [],
    verifiedSeals: [],
    appliedSeals: [],
    checklist: { responses: [] },
    loading: {},
    ...overrides,
  };
}

export async function seedIfNeeded() {
  const done = await getMeta<boolean>("seeded");
  if (done) return;

  const inferiores = ["458715", "458716", "458717", "458718"];
  const superiores = ["458712", "458713", "458714"];
  const allSeals = [
    ...inferiores.map((code, i) => ({
      position: (["SAIDA_1", "SAIDA_2", "SAIDA_3", "SAIDA_4"] as const)[i],
      code, createdAt: NOW(), createdBy: "Cadastro", manual: false,
    })),
    ...superiores.map((code, i) => ({
      position: (["BOCA_1", "BOCA_2", "BOCA_3"] as const)[i],
      code, createdAt: NOW(), createdBy: "Cadastro", manual: false,
    })),
  ];

  const demo1 = buildDemoOrder({
    code: "CAR-2026-000042",
    status: "aguardando_conferencia_inicial",
    expectedSeals: allSeals,
  });

  const demo2 = buildDemoOrder({
    id: crypto.randomUUID(),
    code: "CAR-2026-000041",
    status: "aguardando_cadastro_lacres",
    placa: "HIJ7K89",
    destino: "Campinas/SP",
    tanque: "1202",
    produtoCodigo: "VB1100",
    lote: "VB250521",
    volumeProgramado: 18700,
  });

  const demo3 = buildDemoOrder({
    id: crypto.randomUUID(),
    code: "CAR-2026-000040",
    status: "finalizado",
    placa: "LMN3P45",
    destino: "Belo Horizonte/MG",
    tanque: "1203",
    produtoCodigo: "VF1300",
    lote: "VF250520",
    volumeProgramado: 38400,
    expectedSeals: allSeals,
    verifiedSeals: allSeals.map((s) => ({ code: s.code, verifiedAt: NOW(), verifiedBy: "Mauricio" })),
    appliedSeals: allSeals.map((s) => ({ position: s.position, code: s.code, appliedAt: NOW(), appliedBy: "Mauricio" })),
    loading: { startedAt: NOW(), finishedAt: NOW(), volumeLoaded: 38400, startedBy: "Mauricio", finishedBy: "Mauricio" },
    driver: {
      name: "João da Silva",
      document: "123.456.789-00",
      exitDate: new Date().toISOString().slice(0, 10),
      exitTime: "11:15",
      docsReceived: true,
      driverSignature: "",
      operatorSignature: "",
      finalizedAt: NOW(),
      finalizedBy: "Mauricio",
    },
  });

  await putOrder(demo1);
  await putOrder(demo2);
  await putOrder(demo3);
  await setMeta("orderSeq", 42);
  await setMeta("seeded", true);
}
