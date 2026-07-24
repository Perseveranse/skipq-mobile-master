import { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Platform,
} from "react-native";
import { router } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import {
  activateNextBus,
  addPendingRegistration,
  getBusState,
  type BusState,
} from "@/src/utils/bus";

export default function AgentScreen() {
  const [state, setState] = useState<BusState | null>(null);
  const [loading, setLoading] = useState(false);

  const loadState = async () => {
    const data = await getBusState();
    setState(data);
  };

  useEffect(() => {
    loadState();
  }, []);

  const handleActivateNextBus = async () => {
    setLoading(true);
    const updated = await activateNextBus();
    setState(updated);
    setLoading(false);
  };

  const handleRegisterVehicle = async () => {
    setLoading(true);
    const updated = await addPendingRegistration(
      "vehicle",
      "Premium Shuttle",
      "New bus registration awaiting approval"
    );
    setState(updated);
    setLoading(false);
  };

  const handleRegisterDriver = async () => {
    setLoading(true);
    const updated = await addPendingRegistration(
      "driver",
      "Ama Serwaa",
      "Driver registration awaiting approval"
    );
    setState(updated);
    setLoading(false);
  };

  if (Platform.OS !== "web") {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 24 }}>
        <Text style={{ fontSize: 18, fontWeight: "700", marginBottom: 12 }}>
          Agent dashboard is available on the web only.
        </Text>
        <Text style={{ color: "#666666", textAlign: "center" }}>
          Use the SkipQ web dashboard to activate buses, register vehicles, and manage approvals.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#FAFAFA" }}
      contentContainerStyle={{ paddingBottom: 40 }}
    >
      <View
        style={{
          backgroundColor: "#D32F2F",
          paddingTop: 70,
          paddingBottom: 40,
          paddingHorizontal: 24,
          borderBottomLeftRadius: 40,
          borderBottomRightRadius: 40,
        }}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: "rgba(255, 255, 255, 0.2)",
            justifyContent: "center",
            alignItems: "center",
            marginBottom: 20,
          }}
        >
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>

        <Text
          style={{
            color: "#FFFFFF",
            fontSize: 32,
            fontWeight: "800",
            marginBottom: 8,
          }}
        >
          Agent Dashboard
        </Text>
        <Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 14 }}>
          Manage buses, drivers, and approval requests.
        </Text>
      </View>

      <View style={{ paddingHorizontal: 24, paddingTop: 24 }}>
        <View
          style={{
            backgroundColor: "#FFFFFF",
            borderRadius: 24,
            padding: 24,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 8 },
            shadowOpacity: 0.1,
            shadowRadius: 24,
            elevation: 8,
            marginBottom: 24,
          }}
        >
          <Text
            style={{
              color: "#999999",
              fontSize: 13,
              textTransform: "uppercase",
              marginBottom: 12,
              letterSpacing: 1,
            }}
          >
            Agent update
          </Text>
          <Text
            style={{
              fontSize: 18,
              fontWeight: "700",
              marginBottom: 12,
            }}
          >
            {state?.agentMessage ?? "Loading latest status..."}
          </Text>
          <Text style={{ color: "#666666", lineHeight: 22 }}>
            {state?.agentNote ?? "Synchronizing bus information."}
          </Text>
        </View>

        <View
          style={{
            backgroundColor: "#FFFFFF",
            borderRadius: 24,
            padding: 24,
            marginBottom: 24,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 8 },
            shadowOpacity: 0.08,
            shadowRadius: 20,
            elevation: 6,
          }}
        >
          <Text
            style={{
              fontSize: 16,
              fontWeight: "700",
              marginBottom: 14,
            }}
          >
            Current Active Bus
          </Text>
          <View style={{ marginBottom: 10 }}>
            <Text style={{ color: "#999999" }}>Bus</Text>
            <Text style={{ fontSize: 18, fontWeight: "700" }}>
              {state?.activeBus.name}
            </Text>
          </View>
          <View style={{ marginBottom: 10 }}>
            <Text style={{ color: "#999999" }}>Driver</Text>
            <Text style={{ fontSize: 18, fontWeight: "700" }}>
              {state?.activeBus.driver}
            </Text>
          </View>
          <View>
            <Text style={{ color: "#999999" }}>Seats left</Text>
            <Text style={{ fontSize: 18, fontWeight: "700" }}>
              {state?.activeBus.seatsLeft}/{state?.activeBus.totalSeats}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={handleActivateNextBus}
          disabled={loading}
          style={{
            backgroundColor: "#D32F2F",
            paddingVertical: 18,
            borderRadius: 18,
            alignItems: "center",
            marginBottom: 20,
            opacity: loading ? 0.7 : 1,
          }}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 16 }}>
              Activate Next Bus
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleRegisterVehicle}
          disabled={loading}
          style={{
            backgroundColor: "#FFFFFF",
            borderRadius: 18,
            paddingVertical: 18,
            alignItems: "center",
            marginBottom: 12,
            borderWidth: 1,
            borderColor: "#D32F2F",
          }}
        >
          <Text style={{ color: "#D32F2F", fontWeight: "700", fontSize: 16 }}>
            Register New Vehicle
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleRegisterDriver}
          disabled={loading}
          style={{
            backgroundColor: "#FFFFFF",
            borderRadius: 18,
            paddingVertical: 18,
            alignItems: "center",
            borderWidth: 1,
            borderColor: "#D32F2F",
          }}
        >
          <Text style={{ color: "#D32F2F", fontWeight: "700", fontSize: 16 }}>
            Register New Driver
          </Text>
        </TouchableOpacity>

        <View style={{ marginTop: 32 }}>
          <Text style={{ fontSize: 16, fontWeight: "700", marginBottom: 14 }}>
            Pending Approvals
          </Text>
          {state?.pendingRegistrations.length ? (
            state.pendingRegistrations.map((item) => (
              <View
                key={item.id}
                style={{
                  backgroundColor: "#FFFFFF",
                  borderRadius: 18,
                  padding: 18,
                  marginBottom: 12,
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.05,
                  shadowRadius: 12,
                  elevation: 4,
                }}
              >
                <Text style={{ fontSize: 15, fontWeight: "700" }}>
                  {item.title}
                </Text>
                <Text style={{ color: "#666666", marginTop: 4 }}>
                  {item.subtitle}
                </Text>
              </View>
            ))
          ) : (
            <Text style={{ color: "#999999" }}>
              No pending registrations at the moment.
            </Text>
          )}
        </View>

        <TouchableOpacity
          onPress={() => router.push({ pathname: "/super-admin" } as any)}
          style={{
            marginTop: 30,
            paddingVertical: 16,
            borderRadius: 16,
            alignItems: "center",
            backgroundColor: "rgba(211, 47, 47, 0.12)",
          }}
        >
          <Text style={{ color: "#D32F2F", fontWeight: "700" }}>
            Open Super Admin Approvals
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}
