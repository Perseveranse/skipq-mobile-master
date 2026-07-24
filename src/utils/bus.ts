import { API_URL } from "@/src/config/api";
import { getPhone, getToken } from "@/src/utils/auth";
import { getItem, setItem } from "@/src/utils/storage";

const BUS_STATE_KEY = "skipqBusState";

type BusInfo = {
  id: number;
  name: string;
  driver: string;
  seatsLeft: number;
  totalSeats: number;
};

type QueuedBus = {
  id: number;
  name: string;
};

type PendingRegistration = {
  id: string;
  type: "vehicle" | "driver";
  title: string;
  subtitle: string;
};

export type BusState = {
  activeBus: BusInfo;
  queuedBuses: QueuedBus[];
  agentMessage: string;
  agentNote: string;
  pendingRegistrations: PendingRegistration[];
};

const defaultState: BusState = {
  activeBus: {
    id: 1,
    name: "VIP Sprinter",
    driver: "Kwame Asante",
    seatsLeft: 4,
    totalSeats: 18,
  },
  queuedBuses: [
    { id: 2, name: "VIP Sprinter 2" },
    { id: 3, name: "VIP Sprinter 3" },
  ],
  agentMessage: "Agent has opened booking for the next bus. Stay ready.",
  agentNote: "4 seats left. Finalizing boarding details.",
  pendingRegistrations: [],
};

async function loadStateFromStore(): Promise<BusState> {
  try {
    const stored = await getItem(BUS_STATE_KEY);
    if (!stored) {
      return defaultState;
    }
    return JSON.parse(stored) as BusState;
  } catch {
    return defaultState;
  }
}

async function saveStateToStore(state: BusState): Promise<BusState> {
  await setItem(BUS_STATE_KEY, JSON.stringify(state));
  return state;
}

async function requestBusState(
  path: string,
  options?: RequestInit
): Promise<BusState | null> {
  try {
    const token = await getToken();
    const headers = {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options?.headers as Record<string, string> | undefined),
    };

    const res = await fetch(`${API_URL}${path}`, {
      headers,
      ...options,
    });

    if (!res.ok) {
      return null;
    }

    const state = (await res.json()) as BusState;
    await saveStateToStore(state);
    return state;
  } catch {
    return null;
  }
}

export async function getBusState(): Promise<BusState> {
  return (await requestBusState("/bus-state")) ?? loadStateFromStore();
}

export async function activateNextBus(): Promise<BusState> {
  const remoteState = await requestBusState("/bus-state/activate-next", {
    method: "POST",
  });

  if (remoteState) {
    return remoteState;
  }

  const state = await loadStateFromStore();

  if (state.queuedBuses.length === 0) {
    return saveStateToStore({
      ...state,
      agentMessage: "No scheduled bus is available for activation.",
    });
  }

  const [nextBus, ...rest] = state.queuedBuses;
  const updatedState: BusState = {
    ...state,
    activeBus: {
      id: nextBus.id,
      name: nextBus.name,
      driver: "TBD Driver",
      seatsLeft: 18,
      totalSeats: 18,
    },
    queuedBuses: rest,
    agentMessage: `Agent activated ${nextBus.name}. Loading passengers now.`,
    agentNote: "Next bus is live and ready for boarding.",
  };

  return saveStateToStore(updatedState);
}

export async function addPendingRegistration(
  type: "vehicle" | "driver",
  title: string,
  subtitle: string
): Promise<BusState> {
  const remoteState = await requestBusState("/registrations", {
    method: "POST",
    body: JSON.stringify({ type, title, subtitle }),
  });

  if (remoteState) {
    return remoteState;
  }

  const state = await loadStateFromStore();
  const nextId = `${type}-${Date.now()}`;
  const registration = {
    id: nextId,
    type,
    title,
    subtitle,
  };

  const updatedState: BusState = {
    ...state,
    pendingRegistrations: [registration, ...state.pendingRegistrations],
    agentMessage: `New ${type} registration submitted for approval.`,
  };

  return saveStateToStore(updatedState);
}

export async function bookSeat(phone?: string): Promise<BusState> {
  const currentPhone = phone ?? (await getPhone()) ?? undefined;
  const remoteState = await requestBusState("/bookings", {
    method: "POST",
    body: JSON.stringify(currentPhone ? { phone: currentPhone } : {}),
  });

  if (remoteState) {
    return remoteState;
  }

  const state = await loadStateFromStore();
  return saveStateToStore({
    ...state,
    agentMessage: "Your booking could not be completed right now. Please try again.",
  });
}

export async function approveRegistration(id: string): Promise<BusState> {
  const remoteState = await requestBusState(`/registrations/${id}/approve`, {
    method: "POST",
  });

  if (remoteState) {
    return remoteState;
  }

  const state = await loadStateFromStore();
  const pendingRegistrations = state.pendingRegistrations.filter(
    (item) => item.id !== id
  );

  return saveStateToStore({
    ...state,
    pendingRegistrations,
    agentMessage: "A registration request was approved by super admin.",
  });
}

export default {
  getBusState,
  activateNextBus,
  addPendingRegistration,
  bookSeat,
  approveRegistration,
};
