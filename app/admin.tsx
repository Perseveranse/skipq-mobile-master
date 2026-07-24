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

export default function AdminScreen() {
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadBookings = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/admin/bookings`, {
        headers: {
          Authorization: `Bearer ${token ?? ""}`,
        },
      });

      const data = await res.json();
      if (res.ok) {
        setBookings(data.bookings ?? []);
      }
    } catch (error) {
      console.log("admin bookings error", error);
    } finally {
      setLoading(false);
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

      <Text style={{ fontSize: 28, fontWeight: "800", color: appTheme.text }}>Super Admin Panel</Text>
      <Text style={{ fontSize: 14, color: appTheme.muted, marginTop: 8 }}>Manage bookings, payments, and operations.</Text>

      <View style={{ marginTop: 20, ...cardStyle(), marginBottom: 16 }}>
        <Text style={{ fontSize: 12, fontWeight: "700", color: appTheme.primary, textTransform: "uppercase" }}>Operations overview</Text>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 22, fontWeight: "800", color: appTheme.text }}>{bookings.length}</Text>
            <Text style={{ color: appTheme.muted, marginTop: 4 }}>Total bookings</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 22, fontWeight: "800", color: appTheme.warning }}>3</Text>
            <Text style={{ color: appTheme.muted, marginTop: 4 }}>Action items</Text>
          </View>
        </View>
      </View>

      <View style={{ marginTop: 4 }}>
        {loading ? (
          <ActivityIndicator color={appTheme.primary} />
        ) : bookings.length === 0 ? (
          <View style={{ ...cardStyle(), paddingVertical: 24 }}>
            <Text style={{ color: appTheme.muted, textAlign: "center" }}>No bookings found.</Text>
          </View>
        ) : (
          bookings.map((booking) => (
            <View key={booking.id} style={{ ...cardStyle(), marginBottom: 12 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ fontWeight: "700", color: appTheme.text }}>{booking.phone}</Text>
                <Text style={{ color: appTheme.primary, fontWeight: "700" }}>{booking.status}</Text>
              </View>
              <Text style={{ color: appTheme.muted, marginTop: 6 }}>Bus #{booking.busId} • Seat {booking.seatNumber ?? "-"}</Text>
              <Text style={{ color: appTheme.muted, marginTop: 2 }}>Payment: {booking.paymentStatus}</Text>
              <Text style={{ color: appTheme.muted, marginTop: 2 }}>{booking.notes ?? "No notes"}</Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}
