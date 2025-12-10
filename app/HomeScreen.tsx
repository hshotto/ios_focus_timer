import React, { useEffect, useState, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
  Pressable,
  TextInput,
  FlatList,
} from "react-native";
import { Picker } from "@react-native-picker/picker";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { RootStackParamList } from "../App";
import type { Preset, RoutineItem, FocusSession } from "./types";

const COLORS = {
  bg: "#FFF6EE",
  card: "#FFFFFF",
  text: "#E65A43",
  dim: "#B8A9A2",
  btn: "#FFDBC9",
  btnText: "#E65A43",
  progress: "#E9654A",
  chip: "#FFEADF",
  chipOn: "#FFDBC9",
};

const STORAGE_KEYS = {
  presets: "@focus_timer_presets",
  sessions: "@focus_timer_sessions",
};

export default function HomeScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const [presets, setPresets] = useState<Preset[]>([]);
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [showPresetModal, setShowPresetModal] = useState(false);
  const [editingPreset, setEditingPreset] = useState<Preset | null>(null);

  // 프리셋 로드
  const loadPresets = async () => {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEYS.presets);
      if (data) setPresets(JSON.parse(data));
    } catch (e) {
      console.error("프리셋 로드 실패", e);
    }
  };

  // 세션 로드
  const loadSessions = async () => {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEYS.sessions);
      if (data) setSessions(JSON.parse(data));
    } catch (e) {
      console.error("세션 로드 실패", e);
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      loadPresets();
      loadSessions();
    }, [])
  );

  // 오늘 집중 시간 계산
  const todayStats = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStart = today.getTime();

    const todaySessions = sessions.filter((s) => s.completedAt >= todayStart);
    const totalSeconds = todaySessions.reduce((sum, s) => sum + s.duration, 0);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);

    return { totalSeconds, hours, minutes, count: todaySessions.length };
  }, [sessions]);

  // 주간 통계 (그래프용)
  const weeklyStats = useMemo(() => {
    const week: number[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      date.setHours(0, 0, 0, 0);
      const dayStart = date.getTime();
      const dayEnd = dayStart + 24 * 60 * 60 * 1000;

      const daySessions = sessions.filter(
        (s) => s.completedAt >= dayStart && s.completedAt < dayEnd
      );
      const daySeconds = daySessions.reduce((sum, s) => sum + s.duration, 0);
      week.push(daySeconds);
    }
    const max = Math.max(...week, 1); // 0으로 나누기 방지
    return week.map((s) => ({ seconds: s, height: (s / max) * 100 }));
  }, [sessions]);

  const onPresetPress = (preset: Preset) => {
    nav.navigate("Timer", { preset });
  };

  return (
    <SafeAreaView style={[styles.container, { paddingTop: insets.top }]}>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* 헤더 */}
        <View style={styles.header}>
          <Text style={styles.title}>Focus Bunny</Text>
        </View>

        {/* 통계 카드 */}
        <View style={styles.statsCard}>
          <Text style={styles.statsLabel}>오늘 집중한 시간</Text>
          <Text style={styles.statsTime}>
            {todayStats.hours}시간 {todayStats.minutes}분
          </Text>
          <Text style={styles.statsSub}>{todayStats.count}개 세션 완료</Text>

          {/* 주간 그래프 */}
          <View style={styles.graphContainer}>
            <Text style={styles.graphLabel}>최근 7일</Text>
            <View style={styles.graph}>
              {weeklyStats.map((day, i) => (
                <View key={i} style={styles.graphBarContainer}>
                  <View
                    style={[
                      styles.graphBar,
                      { height: `${day.height}%` },
                    ]}
                  />
                  <Text style={styles.graphDay}>
                    {["일", "월", "화", "수", "목", "금", "토"][
                      (new Date().getDay() - 6 + i + 7) % 7
                    ]}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        {/* 프리셋 섹션 */}
        <View style={styles.presetsSection}>
          <View style={styles.presetsHeader}>
            <Text style={styles.sectionTitle}>내 프리셋</Text>
            <TouchableOpacity
              style={styles.addBtn}
              onPress={() => {
                setEditingPreset(null);
                setShowPresetModal(true);
              }}
            >
              <Text style={styles.addBtnText}>+ 추가</Text>
            </TouchableOpacity>
          </View>

          {presets.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>프리셋이 없습니다</Text>
              <Text style={styles.emptySub}>+ 추가 버튼으로 프리셋을 만들어보세요</Text>
            </View>
          ) : (
            <FlatList
              data={presets}
              keyExtractor={(item) => item.id}
              scrollEnabled={false}
              renderItem={({ item }) => (
                <PresetCard
                  preset={item}
                  onPress={() => onPresetPress(item)}
                  onEdit={() => {
                    setEditingPreset(item);
                    setShowPresetModal(true);
                  }}
                  onDelete={async () => {
                    const updated = presets.filter((p) => p.id !== item.id);
                    setPresets(updated);
                    await AsyncStorage.setItem(
                      STORAGE_KEYS.presets,
                      JSON.stringify(updated)
                    );
                  }}
                />
              )}
            />
          )}
        </View>
      </ScrollView>

      {/* 프리셋 생성/편집 모달 */}
      <PresetModal
        visible={showPresetModal}
        preset={editingPreset}
        onClose={() => {
          setShowPresetModal(false);
          setEditingPreset(null);
        }}
        onSave={async (preset: Preset) => {
          let updated: Preset[];
          if (editingPreset) {
            updated = presets.map((p) => (p.id === preset.id ? preset : p));
          } else {
            updated = [...presets, preset];
          }
          setPresets(updated);
          await AsyncStorage.setItem(
            STORAGE_KEYS.presets,
            JSON.stringify(updated)
          );
          setShowPresetModal(false);
          setEditingPreset(null);
        }}
      />
    </SafeAreaView>
  );
}

// 프리셋 카드 컴포넌트
function PresetCard({
  preset,
  onPress,
  onEdit,
  onDelete,
}: {
  preset: Preset;
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const totalTime = preset.routine.reduce((sum, r) => sum + r.seconds, 0);
  const hours = Math.floor(totalTime / 3600);
  const minutes = Math.floor((totalTime % 3600) / 60);

  return (
    <TouchableOpacity style={styles.presetCard} onPress={onPress}>
      <View style={styles.presetHeader}>
        <View>
          <Text style={styles.presetName}>{preset.name}</Text>
          <Text style={styles.presetTime}>
            총 {hours > 0 ? `${hours}시간 ` : ""}
            {minutes}분
          </Text>
        </View>
        <View style={styles.presetActions}>
          <TouchableOpacity
            onPress={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            style={styles.actionBtn}
          >
            <Text style={styles.actionText}>✏️</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            style={styles.actionBtn}
          >
            <Text style={styles.actionText}>🗑️</Text>
          </TouchableOpacity>
        </View>
      </View>
      <View style={styles.routinePreview}>
        {preset.routine.slice(0, 3).map((r, i) => (
          <View key={i} style={styles.routineChip}>
            <Text style={styles.routineChipText}>
              {r.name} ({Math.floor(r.seconds / 60)}분)
            </Text>
          </View>
        ))}
        {preset.routine.length > 3 && (
          <Text style={styles.moreText}>+{preset.routine.length - 3}개</Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

// 프리셋 생성/편집 모달
function PresetModal({
  visible,
  preset,
  onClose,
  onSave,
}: {
  visible: boolean;
  preset: Preset | null;
  onClose: () => void;
  onSave: (preset: Preset) => void;
}) {
  const [name, setName] = useState("");
  const [routine, setRoutine] = useState<RoutineItem[]>([]);
  const [showRoutineModal, setShowRoutineModal] = useState(false);
  const [editingRoutineIndex, setEditingRoutineIndex] = useState<number | null>(
    null
  );

  useEffect(() => {
    if (preset) {
      setName(preset.name);
      setRoutine(preset.routine);
    } else {
      setName("");
      setRoutine([]);
    }
  }, [preset, visible]);

  const addRoutineItem = (item: RoutineItem) => {
    if (editingRoutineIndex !== null) {
      const updated = [...routine];
      updated[editingRoutineIndex] = item;
      setRoutine(updated);
      setEditingRoutineIndex(null);
    } else {
      setRoutine([...routine, item]);
    }
    setShowRoutineModal(false);
  };

  const savePreset = () => {
    if (!name.trim() || routine.length === 0) return;

    const newPreset: Preset = {
      id: preset?.id || Date.now().toString(),
      name: name.trim(),
      routine,
      createdAt: preset?.createdAt || Date.now(),
    };
    onSave(newPreset);
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.modalBackdrop}>
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>
            {preset ? "프리셋 편집" : "새 프리셋"}
          </Text>

          <Text style={styles.inputLabel}>이름</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="예: 공부, 운동, 명상"
            placeholderTextColor={COLORS.dim}
          />

          <Text style={styles.inputLabel}>루틴</Text>
          <ScrollView style={styles.routineList}>
            {routine.map((r, i) => (
              <View key={i} style={styles.routineItem}>
                <View style={styles.routineItemContent}>
                  <View style={styles.routineItemInfo}>
                    <Text style={styles.routineItemName}>{r.name}</Text>
                    <Text style={styles.routineItemType}>{r.type}</Text>
                    <Text style={styles.routineItemTime}>
                      {Math.floor(r.seconds / 60)}분
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    setEditingRoutineIndex(i);
                    setShowRoutineModal(true);
                  }}
                >
                  <Text style={styles.editRoutineText}>✏️</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setRoutine(routine.filter((_, idx) => idx !== i));
                  }}
                >
                  <Text style={styles.deleteRoutineText}>🗑️</Text>
                </TouchableOpacity>
              </View>
            ))}
            <TouchableOpacity
              style={styles.addRoutineBtn}
              onPress={() => {
                setEditingRoutineIndex(null);
                setShowRoutineModal(true);
              }}
            >
              <Text style={styles.addRoutineText}>+ 루틴 추가</Text>
            </TouchableOpacity>
          </ScrollView>

          <View style={styles.modalButtons}>
            <Pressable style={styles.modalBtnCancel} onPress={onClose}>
              <Text style={styles.modalBtnTextCancel}>취소</Text>
            </Pressable>
            <Pressable
              style={[
                styles.modalBtnSave,
                (!name.trim() || routine.length === 0) && styles.modalBtnDisabled,
              ]}
              onPress={savePreset}
              disabled={!name.trim() || routine.length === 0}
            >
              <Text style={styles.modalBtnTextSave}>저장</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* 루틴 아이템 추가/편집 모달 */}
      <RoutineItemModal
        visible={showRoutineModal}
        item={editingRoutineIndex !== null ? routine[editingRoutineIndex] : null}
        onClose={() => {
          setShowRoutineModal(false);
          setEditingRoutineIndex(null);
        }}
        onSave={addRoutineItem}
      />
    </Modal>
  );
}

// 루틴 아이템 추가/편집 모달
function RoutineItemModal({
  visible,
  item,
  onClose,
  onSave,
}: {
  visible: boolean;
  item: RoutineItem | null;
  onClose: () => void;
  onSave: (item: RoutineItem) => void;
}) {
  const [type, setType] = useState("");
  const [name, setName] = useState("");
  const [hours, setHours] = useState(0);
  const [minutes, setMinutes] = useState(25);

  useEffect(() => {
    if (item) {
      setType(item.type);
      setName(item.name);
      setHours(Math.floor(item.seconds / 3600));
      setMinutes(Math.floor((item.seconds % 3600) / 60));
    } else {
      setType("");
      setName("");
      setHours(0);
      setMinutes(25);
    }
  }, [item, visible]);

  const save = () => {
    if (!name.trim() || !type.trim()) return;
    const seconds = hours * 3600 + minutes * 60;
    onSave({ type: type.trim(), name: name.trim(), seconds });
  };

  // 시간 옵션 생성 (0-23시간, 0-59분)
  const hourOptions = Array.from({ length: 24 }, (_, i) => i);
  const minuteOptions = Array.from({ length: 60 }, (_, i) => i);

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.routineModalBackdrop}>
        <View style={styles.routineModalCard}>
          <Text style={styles.routineModalTitle}>루틴 추가</Text>

          <ScrollView 
            style={styles.routineModalScrollView}
            showsVerticalScrollIndicator={true}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.inputLabel}>유형</Text>
            <TextInput
              style={styles.input}
              value={type}
              onChangeText={setType}
              placeholder="예: 과목명, 유산소, 휴식"
              placeholderTextColor={COLORS.dim}
            />

            <Text style={styles.inputLabel}>이름</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="예: 역사, 수학, 쉬는시간"
              placeholderTextColor={COLORS.dim}
            />

            <Text style={styles.inputLabel}>시간</Text>
            <View style={styles.timePickerRow}>
              <View style={styles.timePickerContainer}>
                <Text style={styles.timePickerLabel}>시간</Text>
                <View style={styles.pickerWrapper}>
                  <Picker
                    selectedValue={hours}
                    onValueChange={(value) => setHours(value)}
                    style={styles.picker}
                    itemStyle={styles.pickerItem}
                  >
                    {hourOptions.map((h) => (
                      <Picker.Item key={h} label={h.toString()} value={h} />
                    ))}
                  </Picker>
                </View>
              </View>
              <View style={styles.timePickerContainer}>
                <Text style={styles.timePickerLabel}>분</Text>
                <View style={styles.pickerWrapper}>
                  <Picker
                    selectedValue={minutes}
                    onValueChange={(value) => setMinutes(value)}
                    style={styles.picker}
                    itemStyle={styles.pickerItem}
                  >
                    {minuteOptions.map((m) => (
                      <Picker.Item key={m} label={m.toString()} value={m} />
                    ))}
                  </Picker>
                </View>
              </View>
            </View>
          </ScrollView>

          <View style={styles.routineModalButtons}>
            <Pressable style={styles.modalBtnCancelSmall} onPress={onClose}>
              <Text style={styles.modalBtnTextCancel}>취소</Text>
            </Pressable>
            <Pressable
              style={[
                styles.modalBtnSaveSmall,
                (!name.trim() || !type.trim()) && styles.modalBtnDisabled,
              ]}
              onPress={save}
              disabled={!name.trim() || !type.trim()}
            >
              <Text style={styles.modalBtnTextSave}>추가</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12 },
  title: { fontSize: 32, fontWeight: "800", color: COLORS.text },

  statsCard: {
    backgroundColor: COLORS.card,
    marginHorizontal: 20,
    marginBottom: 20,
    borderRadius: 20,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  statsLabel: { fontSize: 14, color: COLORS.dim, marginBottom: 8 },
  statsTime: {
    fontSize: 36,
    fontWeight: "800",
    color: COLORS.text,
    marginBottom: 4,
  },
  statsSub: { fontSize: 14, color: COLORS.dim, marginBottom: 20 },
  graphContainer: { marginTop: 16 },
  graphLabel: { fontSize: 14, color: COLORS.dim, marginBottom: 12 },
  graph: {
    flexDirection: "row",
    alignItems: "flex-end",
    height: 120,
    justifyContent: "space-between",
  },
  graphBarContainer: { flex: 1, alignItems: "center", marginHorizontal: 4 },
  graphBar: {
    width: "80%",
    backgroundColor: COLORS.progress,
    borderRadius: 4,
    marginBottom: 8,
    minHeight: 4,
  },
  graphDay: { fontSize: 12, color: COLORS.dim },

  presetsSection: { paddingHorizontal: 20, paddingBottom: 40 },
  presetsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  sectionTitle: { fontSize: 20, fontWeight: "700", color: COLORS.text },
  addBtn: {
    backgroundColor: COLORS.btn,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  addBtnText: { color: COLORS.btnText, fontWeight: "700", fontSize: 14 },
  emptyState: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 40,
    alignItems: "center",
  },
  emptyText: { fontSize: 16, color: COLORS.dim, marginBottom: 8 },
  emptySub: { fontSize: 14, color: COLORS.dim },

  presetCard: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  presetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  presetName: { fontSize: 18, fontWeight: "700", color: COLORS.text },
  presetTime: { fontSize: 14, color: COLORS.dim, marginTop: 4 },
  presetActions: { flexDirection: "row", gap: 8 },
  actionBtn: { padding: 4 },
  actionText: { fontSize: 18 },
  routinePreview: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  routineChip: {
    backgroundColor: COLORS.chip,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  routineChipText: { fontSize: 12, color: COLORS.text },
  moreText: { fontSize: 12, color: COLORS.dim, alignSelf: "center" },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: "90%",
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: COLORS.text,
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.text,
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    backgroundColor: "#F5F5F5",
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: COLORS.text,
  },
  routineList: { maxHeight: 300, marginVertical: 12 },
  routineItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F5F5F5",
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  routineItemContent: { flex: 1, flexDirection: "row", alignItems: "center" },
  routineItemType: { fontSize: 12, color: COLORS.dim, marginTop: 2 },
  routineItemInfo: { flex: 1 },
  routineItemName: { fontSize: 16, fontWeight: "600", color: COLORS.text },
  routineItemTime: { fontSize: 14, color: COLORS.dim, marginTop: 2 },
  editRoutineText: { fontSize: 18, marginRight: 8 },
  deleteRoutineText: { fontSize: 18 },
  addRoutineBtn: {
    backgroundColor: COLORS.chip,
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    marginTop: 8,
  },
  addRoutineText: { color: COLORS.text, fontWeight: "600" },
  modalButtons: {
    flexDirection: "row",
    gap: 12,
    marginTop: 20,
    justifyContent: "flex-end",
  },
  modalBtnCancel: {
    backgroundColor: "#F5F5F5",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  modalBtnSave: {
    flex: 1,
    backgroundColor: COLORS.progress,
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
  },
  modalBtnDisabled: { opacity: 0.5 },
  modalBtnTextCancel: { color: COLORS.dim, fontWeight: "700", fontSize: 14 },
  modalBtnTextSave: { color: "#fff", fontWeight: "700", fontSize: 14 },

  routineModalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  routineModalCard: {
    backgroundColor: COLORS.card,
    borderRadius: 24,
    padding: 24,
    width: "85%",
    maxHeight: "80%",
  },
  routineModalTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: COLORS.text,
    marginBottom: 20,
  },
  routineModalScrollView: {
    maxHeight: 400,
  },
  typeSelector: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },
  typeBtn: {
    flex: 1,
    backgroundColor: "#F5F5F5",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  typeBtnActive: { backgroundColor: COLORS.chipOn },
  typeBtnText: { fontSize: 16, color: COLORS.dim },
  typeBtnTextActive: { color: COLORS.text, fontWeight: "700" },
  timeInputRow: { flexDirection: "row", gap: 12 },
  timeInput: { flex: 1 },
  timeInputLabel: {
    fontSize: 12,
    color: COLORS.dim,
    marginBottom: 8,
  },
  timeInputField: {
    backgroundColor: "#F5F5F5",
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: COLORS.text,
  },
  timePickerRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },
  timePickerContainer: {
    flex: 1,
  },
  timePickerLabel: {
    fontSize: 12,
    color: COLORS.dim,
    marginBottom: 8,
  },
  pickerWrapper: {
    backgroundColor: "#F5F5F5",
    borderRadius: 12,
    overflow: "hidden",
    height: 150,
  },
  picker: {
    height: 150,
  },
  pickerItem: {
    fontSize: 18,
    color: COLORS.text,
  },
  modalBtnSaveSmall: {
    backgroundColor: COLORS.progress,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
    alignItems: "center",
    minWidth: 80,
  },
  modalBtnCancelSmall: {
    backgroundColor: "#F5F5F5",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  routineModalButtons: {
    flexDirection: "row",
    gap: 12,
    marginTop: 20,
    justifyContent: "flex-end",
  },
});
