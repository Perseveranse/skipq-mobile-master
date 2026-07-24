import { API_URL } from "@/src/config/api";
import { appTheme, cardStyle } from "@/src/ui/theme";
import { getToken } from "@/src/utils/auth";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    ScrollView,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

type BookingItem = {
  id: string;
  phone: string;
  busId: number;
  status: string;
  paymentStatus: string;
  seatNumber: number | null;
  notes: string | null;
  createdAt: string;
};

type ActiveBusInfo = {
  id: number;
  name: string;
};

export default function DriverScreen() {
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [activeBus, setActiveBus] = useState<ActiveBusInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const loadBookings = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/driver/bookings`, {
        headers: {
          Authorization: `Bearer ${token ?? ""}`,
        },
      });

      const data = await res.json();
      if (res.ok) {
        setBookings(data.bookings ?? []);
        setActiveBus(data.activeBus ?? null);
      }
    } catch (error) {
      console.log("driver bookings error", error);
    } finally {
      setLoading(false);
    }
  };

  const confirmBooking = async (id: string) => {
    const token = await getToken();
    const res = await fetch(`${API_URL}/driver/bookings/${id}/confirm`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token ?? ""}`,
      },
    });

    if (res.ok) {
      await loadBookings();
    }
  };

  useEffect(() => {
    loadBookings();
  }, []);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: appTheme.background }} contentContainerStyle={{ padding: 24, paddingBottom: 60 }}>
      <TouchableOpacity onPress={() => router.back()} style={{ marginBottom: 20 }}>
        <Ionicons name="arrow-back" size={24} color={appTheme.primary} />
      </TouchableOpacity>

      <Text style={{ fontSize: 28, fontWeight: "800", color: appTheme.text }}>Driver Dashboard</Text>
      <Text style={{ fontSize: 14, color: appTheme.muted, marginTop: 8 }}>
        {activeBus ? `Active trip: ${activeBus.name}` : "No active trip loaded yet."}
      </Text>

      <View style={{ marginTop: 20, ...cardStyle(), marginBottom: 20 }}>
        <Text style={{ fontSize: 12, fontWeight: "700", color: appTheme.primary, textTransform: "uppercase" }}>Today at a glance</Text>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 22, fontWeight: "800", color: appTheme.text }}>{bookings.length}</Text>
            <Text style={{ color: appTheme.muted, marginTop: 4 }}>Pending bookings</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 22, fontWeight: "800", color: appTheme.success }}>{activeBus ? "Live" : "Idle"}</Text>
            <Text style={{ color: appTheme.muted, marginTop: 4 }}>Trip status</Text>
          </View>
        </View>
      </View>

      <View style={{ marginTop: 4 }}>
        {loading ? (
          <ActivityIndicator color={appTheme.primary} />
        ) : bookings.length === 0 ? (
          <View style={{ ...cardStyle(), paddingVertical: 24 }}>
            <Text style={{ color: appTheme.muted, textAlign: "center" }}>No bookings yet.</Text>
          </View>
        ) : (
          bookings.map((booking) => (
            <View key={booking.id} style={{ ...cardStyle(), marginBottom: 12 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ fontWeight: "700", color: appTheme.text }}>{booking.phone}</Text>
                <Text style={{ color: appTheme.primary, fontWeight: "700" }}>{booking.status}</Text>
              </View>
              <Text style={{ color: appTheme.muted, marginTop: 6 }}>Seat: {booking.seatNumber ?? "-"}</Text>
              <Text style={{ color: appTheme.muted, marginTop: 2 }}>Payment: {booking.paymentStatus}</Text>
              <Text style={{ color: appTheme.muted, marginTop: 2 }}>{booking.notes ?? "No notes"}</Text>
              <TouchableOpacity onPress={() => confirmBooking(booking.id)} style={{ marginTop: 12, backgroundColor: appTheme.primary, paddingVertical: 10, borderRadius: 10, alignItems: "center" }}>
                <Text style={{ color: appTheme.surface, fontWeight: "700" }}>Confirm Boarding</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}
