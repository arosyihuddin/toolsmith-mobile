import { useState } from "react";
import { errorMessage } from "../shared/http";
import { space } from "../theme";
import { Button, Card, Field, Notice, Text } from "../ui";
import type { InstanceInput } from "../session/SessionProvider";

/** Add/edit form for a runtime instance. The token is only shown while typing. */
export function InstanceForm({
  initial,
  editing,
  submitLabel,
  onSubmit,
}: {
  initial?: Partial<InstanceInput>;
  editing?: boolean;
  submitLabel: string;
  onSubmit: (input: InstanceInput) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [baseUrl, setBaseUrl] = useState(initial?.baseUrl ?? "");
  const [credential, setCredential] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ name, baseUrl, credential });
    } catch (e) {
      setError(errorMessage(e, "Gagal menyimpan instance."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card style={{ gap: space(4) }}>
        <Field label="Nama" value={name} onChangeText={setName} placeholder="Server saya" autoCapitalize="words" />
        <Field
          label="Alamat runtime"
          value={baseUrl}
          onChangeText={setBaseUrl}
          placeholder="https://toolsmith.contoh.com"
          keyboardType="url"
          hint="Alamat https (domain, tunnel atau https://nama.ts.net), atau IP Tailscale/jaringan lokal + port Toolsmith, mis. 100.x.y.z:48766."
        />
        <Field
          label="Token API"
          value={credential}
          onChangeText={setCredential}
          placeholder={editing ? "Kosongkan untuk memakai token lama" : "TOOLSMITH_API_TOKEN"}
          secureTextEntry
          hint="Dari security.api_token di ~/.toolsmith/config/config.yml. Disimpan terenkripsi di perangkat ini."
          onSubmitEditing={submit}
        />
        <Button title={submitLabel} variant="primary" onPress={submit} loading={busy} disabled={!baseUrl.trim() || (!editing && !credential.trim())} />
      </Card>
      {error ? <Notice text={error} /> : null}
      <Text size="xs" tone="faint" style={{ lineHeight: 17 }}>App menghubungi runtime langsung di alamat itu untuk memeriksa alamat dan token sebelum menyimpan. HTTP biasa hanya bisa untuk IP Tailscale atau jaringan lokal.</Text>
    </>
  );
}
