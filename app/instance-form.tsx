import { router, useLocalSearchParams } from "expo-router";
import { InstanceForm } from "../src/components/InstanceForm";
import { useSession } from "../src/session/SessionProvider";
import { Screen } from "../src/ui";

export default function InstanceFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { instances, addInstance, updateInstance } = useSession();
  const existing = id ? instances.find((i) => i.id === id) : undefined;
  return (
    <Screen>
      <InstanceForm
        initial={existing ? { name: existing.name, baseUrl: existing.baseUrl } : undefined}
        editing={!!existing}
        submitLabel={existing ? "Simpan" : "Tambah"}
        onSubmit={async (input) => {
          if (existing) await updateInstance(existing.id, input);
          else await addInstance(input);
          router.back();
        }}
      />
    </Screen>
  );
}
