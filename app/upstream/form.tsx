import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Switch } from "react-native";
import { lines } from "../../src/lib/format";
import { upstreamApi } from "../../src/shared/api";
import { errorMessage } from "../../src/shared/http";
import type { UpstreamAuthType, UpstreamServerInput, UpstreamTestResult, UpstreamTransport } from "../../src/shared/types";
import { Button, Card, CodeInput, Field, Loading, Notice, Row, Screen, Segmented, Text } from "../../src/ui";

/** "KEY=value" per line -> record. Empty lines ignored. */
function parsePairs(text: string, sep = "="): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of lines(text)) {
    const i = line.indexOf(sep);
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + sep.length).trim();
  }
  return out;
}

export default function UpstreamFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [loaded, setLoaded] = useState(!id);
  const [name, setName] = useState("");
  const [transport, setTransport] = useState<UpstreamTransport>("stdio");
  const [command, setCommand] = useState("");
  const [args, setArgs] = useState("");
  const [cwd, setCwd] = useState("");
  const [env, setEnv] = useState("");
  const [url, setUrl] = useState("");
  const [authType, setAuthType] = useState<UpstreamAuthType>("none");
  const [authSecret, setAuthSecret] = useState("");
  const [headers, setHeaders] = useState("");
  const [readRoots, setReadRoots] = useState("");
  const [writeRoots, setWriteRoots] = useState("");
  const [timeoutMs, setTimeoutMs] = useState("30000");
  const [enabled, setEnabled] = useState(true);
  const [hasSecret, setHasSecret] = useState(false);
  const [busy, setBusy] = useState<"save" | "test" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [test, setTest] = useState<UpstreamTestResult | null>(null);

  useEffect(() => {
    if (!id) return;
    upstreamApi.get(id).then(({ server: s }) => {
      setName(s.name); setTransport(s.transport); setCommand(s.command ?? ""); setArgs(s.args.join("\n")); setCwd(s.cwd ?? "");
      setUrl(s.url ?? ""); setAuthType(s.authType); setHasSecret(s.hasAuthSecret); setReadRoots(s.readRoots.join("\n")); setWriteRoots(s.writeRoots.join("\n"));
      setTimeoutMs(String(s.timeoutMs)); setEnabled(s.enabled); setLoaded(true);
    }).catch((e) => { setError(errorMessage(e, "Gagal memuat server")); setLoaded(true); });
  }, [id]);

  const input = (): UpstreamServerInput => {
    const base: UpstreamServerInput = {
      ...(id ? { id } : {}),
      name: name.trim(),
      transport,
      readRoots: lines(readRoots),
      writeRoots: lines(writeRoots),
      timeoutMs: Number(timeoutMs) || 30000,
      enabled,
    };
    if (transport === "stdio") {
      base.command = command.trim();
      base.args = lines(args);
      if (cwd.trim()) base.cwd = cwd.trim();
      const envPairs = parsePairs(env);
      if (Object.keys(envPairs).length) base.env = envPairs;
    } else {
      base.url = url.trim();
      base.authType = authType;
      if (authType !== "none" && authSecret) base.authSecret = authSecret;
      const headerPairs = parsePairs(headers, ":");
      if (Object.keys(headerPairs).length) base.headers = headerPairs;
    }
    return base;
  };

  const run = async (kind: "save" | "test") => {
    setBusy(kind); setError(null);
    try {
      if (kind === "test") setTest(await upstreamApi.test(input()));
      else {
        if (id) await upstreamApi.update(id, input());
        else await upstreamApi.create(input());
        router.back();
      }
    } catch (e) {
      setError(errorMessage(e, kind === "test" ? "Tes koneksi gagal" : "Gagal menyimpan"));
    } finally { setBusy(null); }
  };

  if (!loaded) return <Loading />;
  const valid = name.trim() && (transport === "stdio" ? command.trim() : url.trim());
  return (
    <Screen>
      <Stack.Screen options={{ title: id ? "Ubah server" : "Tambah server" }} />
      <Card>
        <Field label="Nama" value={name} onChangeText={setName} autoCapitalize="words" />
        <Text size="sm" tone="muted" weight="500">Transport</Text>
        <Segmented options={[{ value: "stdio", label: "stdio" }, { value: "streamable-http", label: "HTTP" }]} value={transport} onChange={setTransport} />
        {transport === "stdio" ? (
          <>
            <Field label="Command" value={command} onChangeText={setCommand} placeholder="npx" />
            <Text size="sm" tone="muted" weight="500">Argumen (satu per baris)</Text>
            <CodeInput value={args} onChangeText={setArgs} style={{ minHeight: 80 }} placeholder={"-y\n@modelcontextprotocol/server-github"} />
            <Field label="Working directory" value={cwd} onChangeText={setCwd} placeholder="opsional" />
            <Text size="sm" tone="muted" weight="500">Environment (KEY=value per baris)</Text>
            <CodeInput value={env} onChangeText={setEnv} style={{ minHeight: 80 }} placeholder={id ? "Kosongkan untuk mempertahankan nilai lama" : "GITHUB_TOKEN=…"} />
          </>
        ) : (
          <>
            <Field label="URL" value={url} onChangeText={setUrl} keyboardType="url" placeholder="https://example.com/mcp" />
            <Text size="sm" tone="muted" weight="500">Autentikasi</Text>
            <Segmented options={[{ value: "none", label: "Tanpa" }, { value: "bearer", label: "Bearer" }, { value: "api-key", label: "API key" }]} value={authType} onChange={setAuthType} />
            {authType !== "none" ? <Field label="Secret" value={authSecret} onChangeText={setAuthSecret} secureTextEntry placeholder={hasSecret ? "Kosongkan untuk mempertahankan" : ""} /> : null}
            <Text size="sm" tone="muted" weight="500">Header tambahan (Nama: nilai per baris)</Text>
            <CodeInput value={headers} onChangeText={setHeaders} style={{ minHeight: 70 }} />
          </>
        )}
        <Text size="sm" tone="muted" weight="500">Read roots (satu per baris)</Text>
        <CodeInput value={readRoots} onChangeText={setReadRoots} style={{ minHeight: 60 }} />
        <Text size="sm" tone="muted" weight="500">Write roots (satu per baris)</Text>
        <CodeInput value={writeRoots} onChangeText={setWriteRoots} style={{ minHeight: 60 }} />
        <Field label="Timeout (ms)" value={timeoutMs} onChangeText={setTimeoutMs} keyboardType="number-pad" />
        <Row style={{ justifyContent: "space-between" }}>
          <Text>Aktif</Text>
          <Switch value={enabled} onValueChange={setEnabled} />
        </Row>
      </Card>
      {error ? <Notice text={error} /> : null}
      {test ? (
        <Notice tone="info" text={`Terhubung ke ${test.serverInfo.name}${test.serverInfo.version ? " " + test.serverInfo.version : ""}: ${test.tools.length} tool (${test.tools.slice(0, 8).map((x) => x.name).join(", ")}${test.tools.length > 8 ? ", …" : ""})`} />
      ) : null}
      <Row>
        <Button title="Tes koneksi" onPress={() => void run("test")} loading={busy === "test"} disabled={!valid || busy !== null} />
        <Button title="Simpan" variant="primary" onPress={() => void run("save")} loading={busy === "save"} disabled={!valid || busy !== null} />
      </Row>
    </Screen>
  );
}
