import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

const origin = "http://127.0.0.1:8080";
const env = {
  ...process.env,
  POSTGRES_PASSWORD: randomBytes(24).toString("hex"),
  RABBITMQ_PASSWORD: randomBytes(24).toString("hex"),
  SESSION_SECRET: randomBytes(32).toString("hex"),
  GRAFANA_PASSWORD: randomBytes(24).toString("hex"),
  // Smoke-test the checked-in snapshot regardless of its age.
  CATALOG_MAX_AGE_DAYS: "Infinity",
};
const compose = (args, stdio = "inherit") =>
  execFileSync(
    "docker",
    [
      "compose",
      "-p",
      "manabinder-smoke",
      "-f",
      "compose.services.yaml",
      ...args,
    ],
    { env, stdio },
  );

async function request(path, options) {
  const response = await fetch(origin + path, {
    signal: AbortSignal.timeout(5000),
    ...options,
  });
  if (!response.ok)
    throw Error(`Stack smoke failed ${path}: ${response.status} ${await response.text()}`);
  return response;
}

async function waitForEdge() {
  const deadline = Date.now() + 30_000;
  while (true) {
    try {
      return await (await request("/readyz")).json();
    } catch (error) {
      if (Date.now() >= deadline) throw error;
      await delay(500);
    }
  }
}

try {
  compose(["up", "--build", "-d", "--wait", "--wait-timeout", "180"]);
  await waitForEdge();
  await (await request("/")).text();
  await (await request("/api/funding")).json();
  const session = await (await request("/api/session")).json();
  const response = await request("/api/signup", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
      "x-csrf-token": session.csrfToken,
    },
    body: JSON.stringify({
      email: "smoke@example.test",
      nickname: "Container smoke",
      password: randomBytes(16).toString("hex"),
    }),
  });
  if (response.status !== 201)
    throw Error(`Container signup returned ${response.status}, expected 201`);
  await response.json();
  let sent = false;
  for (let i = 0; i < 40; i++) {
    const output = compose(
      [
        "exec",
        "-T",
        "db",
        "psql",
        "-U",
        "manabinder",
        "-At",
        "-c",
        "SELECT count(*) FROM mail_outbox WHERE status='sent'",
      ],
      ["ignore", "pipe", "inherit"],
    );
    if (Number(output.toString().trim()) >= 1) {
      sent = true;
      break;
    }
    await delay(500);
  }
  if (!sent) throw Error("Outbox -> RabbitMQ -> worker did not deliver");
  console.log("Container stack and real broker mail pipeline passed");
} catch (error) {
  try {
    compose(["logs", "--no-color", "--tail", "50"]);
  } catch (logError) {
    console.error("Could not read smoke stack logs:", logError.message);
  }
  throw error;
} finally {
  compose(["down", "--volumes"]);
}
