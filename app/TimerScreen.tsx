import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, Animated, Easing,
  LayoutChangeEvent, Modal, Pressable, Image,
} from "react-native";
import { Picker } from "@react-native-picker/picker";
import { useKeepAwake } from "expo-keep-awake";
import * as Haptics from "expo-haptics";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurView } from "expo-blur";
import { useRoute } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { RootStackParamList } from "../App";
import type { Preset, RoutineItem, FocusSession } from "./types";

const STORAGE_KEYS = {
  sessions: "@focus_timer_sessions",
};

const AnimatedImage = Animated.createAnimatedComponent(Image);
const bunnyPng = require("../assets/bunny.png");


const COLORS = {
  bg: "#FFF6EE",
  track: "#F5DCD2",
  progress: "#E9654A",
  text: "#E65A43",
  dim: "#B8A9A2",
  btnBg: "#F8E6DE",
  chip: "#FFEADF",
  chipOn: "#FFDBC9",
  successRing: "#FFDBC9",
};

const pad = (n: number) => n.toString().padStart(2, "0");

export default function TimerScreen() {
  useKeepAwake();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const preset = (route.params as { preset?: Preset })?.preset;

  // 루틴 상태
  const [routineIndex, setRoutineIndex] = useState(0);
  const [currentRoutine, setCurrentRoutine] = useState<RoutineItem | null>(
    preset && preset.routine.length > 0 ? preset.routine[0] : null
  );

  // 시간/상태
  const initialSeconds = currentRoutine?.seconds || 25 * 60;
  const [duration, setDuration] = useState(initialSeconds);
  const [remaining, setRemaining] = useState(initialSeconds);
  const [isRunning, setIsRunning] = useState(false);
  const [trackWidth, setTrackWidth] = useState(0);

  const progress = useRef(new Animated.Value(0)).current;

  // 커스텀 피커 (프리셋 없을 때만)
  const [showPicker, setShowPicker] = useState(false);
  const [pickMin, setPickMin] = useState(Math.floor(initialSeconds / 60));
  const [pickSec, setPickSec] = useState(initialSeconds % 60);

  // currentRoutine 변경 시 duration/remaining 업데이트
  useEffect(() => {
    if (currentRoutine) {
      setDuration(currentRoutine.seconds);
      setRemaining(currentRoutine.seconds);
      progress.setValue(0);
    }
  }, [currentRoutine]);

  // 표시 시간
  const mmss = useMemo(() => {
    const m = Math.floor(remaining / 60);
    const s = remaining % 60;
    return `${pad(m)}:${pad(s)}`;
  }, [remaining]);

  // 다음 루틴으로 이동
  const moveToNextRoutine = async () => {
    if (!preset || !currentRoutine) return;

    // 세션 저장 (모든 루틴 저장)
    try {
      const existing = await AsyncStorage.getItem(STORAGE_KEYS.sessions);
      const sessions: FocusSession[] = existing ? JSON.parse(existing) : [];
      sessions.push({
        id: Date.now().toString(),
        presetId: preset.id,
        presetName: preset.name,
        duration: currentRoutine.seconds,
        completedAt: Date.now(),
      });
      await AsyncStorage.setItem(STORAGE_KEYS.sessions, JSON.stringify(sessions));
    } catch (e) {
      console.error("세션 저장 실패", e);
    }

    const nextIndex = routineIndex + 1;
    if (nextIndex < preset.routine.length) {
      const next = preset.routine[nextIndex];
      setRoutineIndex(nextIndex);
      setCurrentRoutine(next);
      setDuration(next.seconds);
      setRemaining(next.seconds);
      progress.setValue(0);
      // 자동으로 다음 타이머 시작
      setTimeout(() => {
        setIsRunning(true);
        animateToEnd(next.seconds * 1000);
      }, 500);
    }
  };

  // tick
  useEffect(() => {
    if (!isRunning) return;
    const id = setInterval(() => {
      setRemaining((r) => {
        if (r <= 0) {
          clearInterval(id);
          setIsRunning(false);
          // 완료 시 햅틱
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          // 루틴이 있으면 다음으로 이동
          if (preset && routineIndex < preset.routine.length - 1) {
            moveToNextRoutine();
          }
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [isRunning, preset, routineIndex, currentRoutine]);

  // 애니메이션
  const animateToEnd = (ms: number) => {
    Animated.timing(progress, {
      toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: false,
    }).start(({ finished }) => finished && setIsRunning(false));
  };

  // 컨트롤
  const onStart = () => {
    if (remaining <= 0) return;
    setIsRunning(true);
    animateToEnd(remaining * 1000);
  };
  const onPause = () => { if (isRunning) { setIsRunning(false); progress.stopAnimation(); } };
  const onReset = () => {
    setIsRunning(false); progress.stopAnimation(); progress.setValue(0); setRemaining(duration);
  };

  // 완료 후 동작
  const onRestart = () => {
    // 루틴 처음부터 다시 시작
    if (preset && preset.routine.length > 0) {
      const first = preset.routine[0];
      setRoutineIndex(0);
      setCurrentRoutine(first);
      setDuration(first.seconds);
      setRemaining(first.seconds);
      progress.setValue(0);
      setIsRunning(true);
      animateToEnd(first.seconds * 1000);
    } else {
      // 일반 타이머 재시작
      progress.setValue(0);
      setRemaining(duration);
      setIsRunning(true);
      animateToEnd(duration * 1000);
    }
  };
  const onEnd = () => nav.navigate("Home");

  // 레이아웃/매핑
  const onTrackLayout = (e: LayoutChangeEvent) => setTrackWidth(e.nativeEvent.layout.width);
  const bunnyX = progress.interpolate({ inputRange: [0, 1], outputRange: [0, Math.max(0, trackWidth - 56)] });
  const barWidth = progress.interpolate({ inputRange: [0, 1], outputRange: [0, Math.max(0, trackWidth)] });

  const running = isRunning && remaining > 0;
  const finished = remaining === 0;

  // 프리셋/커스텀
  const usePreset = (sec: number) => {
    if (isRunning) return;
    setDuration(sec); setRemaining(sec); progress.stopAnimation(); progress.setValue(0);
    setPickMin(Math.floor(sec / 60)); setPickSec(sec % 60);
  };
  const confirmCustom = () => {
    const total = pickMin * 60 + pickSec;
    setShowPicker(false); usePreset(Math.max(0, total));
  };
  const minutes = Array.from({ length: 181 }, (_, i) => i);
  const seconds = Array.from({ length: 60 }, (_, i) => i);

  return (
    <SafeAreaView style={[styles.safe, { paddingTop: insets.top }]}>
      {/* 상단 프리셋 (프리셋 없을 때만) */}
      {!preset && (
        <View style={styles.chips}>
          <Chip label="25m" onPress={() => usePreset(25 * 60)} disabled={isRunning} active={duration === 25 * 60} />
          <Chip label="15m" onPress={() => usePreset(15 * 60)} disabled={isRunning} active={duration === 15 * 60} />
          <Chip label="5m"  onPress={() => usePreset(5 * 60)}  disabled={isRunning} active={duration === 5 * 60} />
          <Chip label="Custom" onPress={() => !isRunning && setShowPicker(true)} disabled={isRunning} />
        </View>
      )}
      {preset && (
        <View style={styles.presetHeader}>
          <Text style={styles.presetHeaderText}>{preset.name}</Text>
        </View>
      )}

      {/* 중앙 영역: 타이머 카드가 수직 가운데로 오도록 */}
      <View style={styles.centerArea}>
        <View style={styles.card}>
          <Text style={styles.timeText}>{mmss}</Text>

          {/* 직선 트랙 */}
          <View style={styles.trackWrap} onLayout={onTrackLayout}>
            <View style={styles.trackBase} />
            <Animated.View style={[styles.progressBar, { width: barWidth }]} />
            {/* 🐰 이모지 → PNG 이미지 */}
            <AnimatedImage
              source={bunnyPng}
              style={[
                styles.bunnyImg,
                { transform: [{ translateX: bunnyX }] }
              ]}
              resizeMode="contain"
            />
            {/* finish line */}
            <View style={styles.finishWrap}>
              <View style={styles.flagPole} />
              <View style={styles.flag} />
            </View>
          </View>

          {/* 컨트롤 버튼, 힌트 등 기존 그대로 */}
          <View style={styles.buttons}>
            <CircleButton label="✖" onPress={onReset} />
            {running ? (
              <CircleButton label="⏸" onPress={onPause} textColor="#000" />
            ) : finished ? (
              <CircleButton label="▶" onPress={onRestart} />
            ) : (
              <CircleButton label="▶" onPress={onStart} />
            )}
          </View>

          <Text style={styles.hint}>
            {currentRoutine
              ? `${currentRoutine.name} (${Math.floor(duration / 60)}분 ${duration % 60}초)`
              : `설정: ${Math.floor(duration / 60)}분 ${duration % 60}초`}
          </Text>
          {preset && preset.routine.length > 1 && (
            <Text style={styles.routineProgress}>
              {routineIndex + 1} / {preset.routine.length}
            </Text>
          )}
        </View>
      </View>

      {/* ✅ 완료 오버레이 (모던+iOS 느낌, 귀여움) */}
      <Modal visible={finished} transparent animationType="fade">
        <BlurView intensity={20} style={styles.doneBackdrop}>
          <View style={styles.doneCard}>
            <View style={styles.ring}>
              <Text style={styles.doneEmoji}>🐰🏁</Text>
            </View>
            <Text style={styles.doneTitle}>완료!</Text>
            <Text style={styles.doneSub}>한 세션 잘 해냈어 👏</Text>

            <View style={styles.doneButtons}>
              <Pressable style={[styles.doneBtn, styles.doneGhost]} onPress={onEnd}>
                <Text style={[styles.doneBtnText, { color: "#444" }]}>✖</Text>
              </Pressable>
              <Pressable style={[styles.doneBtn, styles.donePrimary]} onPress={onRestart}>
                <Text style={[styles.doneBtnText, { color: "#fff" }]}>재시작</Text>
              </Pressable>
            </View>
          </View>
        </BlurView>
      </Modal>

      {/* 커스텀 시간 선택 모달 */}
      <Modal visible={showPicker} transparent animationType="slide" onRequestClose={() => setShowPicker(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>시간 설정</Text>
            <View style={styles.pickersRow}>
              <View style={styles.pickerCol}>
                <Text style={styles.pickerLabel}>분</Text>
                <Picker selectedValue={pickMin} onValueChange={setPickMin} style={styles.picker} itemStyle={{ fontSize: 20 }}>
                  {minutes.map((m) => <Picker.Item key={m} label={`${m}`} value={m} />)}
                </Picker>
              </View>
              <View style={styles.pickerCol}>
                <Text style={styles.pickerLabel}>초</Text>
                <Picker selectedValue={pickSec} onValueChange={setPickSec} style={styles.picker} itemStyle={{ fontSize: 20 }}>
                  {seconds.map((s) => <Picker.Item key={s} label={`${s}`} value={s} />)}
                </Picker>
              </View>
            </View>
            <View style={styles.modalButtons}>
              <Pressable style={[styles.modalBtn, { backgroundColor: "#eee" }]} onPress={() => setShowPicker(false)}>
                <Text style={[styles.modalBtnText, { color: "#444" }]}>취소</Text>
              </Pressable>
              <Pressable style={[styles.modalBtn, { backgroundColor: COLORS.progress }]} onPress={confirmCustom}>
                <Text style={[styles.modalBtnText, { color: "#fff" }]}>설정</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

/* 공용 작은 컴포넌트 */
function Chip({ label, onPress, disabled, active }: { label: string; onPress: () => void; disabled?: boolean; active?: boolean; }) {
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled}
      style={[styles.chip, { backgroundColor: active ? COLORS.chipOn : COLORS.chip, opacity: disabled ? 0.5 : 1 }]}>
      <Text style={styles.chipText}>{label}</Text>
    </TouchableOpacity>
  );
}
function CircleButton({ label, onPress, textColor }: { label: string; onPress: () => void; textColor?: string; }) {
  return (
    <TouchableOpacity onPress={onPress} style={styles.circleBtn}>
      <Text style={[styles.circleBtnText, textColor ? { color: textColor } : null]}>{label}</Text>
    </TouchableOpacity>
  );
}

/* 스타일 */
const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  // 상단 프리셋 영역
  chips: {
    width: "88%",
    flexDirection: "row",
    gap: 10,
    alignSelf: "center",
    marginTop: 6,
    marginBottom: 8,
  },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18 },
  chipText: { color: COLORS.text, fontWeight: "600" },

  // 👇 중앙에 카드가 오도록 하는 래퍼
  centerArea: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingBottom: 24, // 홈 인디케이터/하단 여백 고려
  },
  card: {
    width: "88%",
    borderRadius: 24,
    backgroundColor: "#FFF",
    paddingVertical: 24,
    paddingHorizontal: 20,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  timeText: {
    fontSize: 48,
    color: COLORS.text,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 18,
  },

  trackWrap: {
    height: 72,                // 살짝 높여서 토끼 여유
    justifyContent: "center",
    marginVertical: 8,
  },
  trackBase: {
    position: "absolute",
    left: 0, right: 0,
    height: 14,
    borderRadius: 8,
    backgroundColor: COLORS.track,
  },
  progressBar: {
    position: "absolute",
    left: 0,
    height: 14,
    borderRadius: 8,
    backgroundColor: COLORS.progress,
  },
  // 🐰 PNG 이미지 스타일 (이모지 대신)
  bunnyImg: {
    position: "absolute",
    left: 0,
    width: 56,     // 토끼 이미지 폭
    height: 36,    // 토끼 이미지 높이
  },
  finishWrap: {
    position: "absolute",
    right: -2,
    alignItems: "center",
    height: 40,
    flexDirection: "column",
    justifyContent: "flex-end",
  },
  flagPole: { width: 3, height: 28, backgroundColor: COLORS.progress, borderRadius: 2 },
  flag: { position: "absolute", bottom: 18, left: 3, width: 16, height: 10, backgroundColor: COLORS.progress, borderTopRightRadius: 3, borderBottomRightRadius: 3, opacity: 0.9 },

  buttons: { marginTop: 22, flexDirection: "row", justifyContent: "space-between" },
  circleBtn: { backgroundColor: COLORS.btnBg, width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  circleBtnText: { fontSize: 22, color: COLORS.progress, fontWeight: "700" },
  hint: { textAlign: "center", marginTop: 12, color: COLORS.dim },
  routineProgress: { textAlign: "center", marginTop: 4, color: COLORS.dim, fontSize: 12 },
  presetHeader: { width: "88%", alignSelf: "center", marginTop: 6, marginBottom: 8 },
  presetHeaderText: { fontSize: 18, fontWeight: "700", color: COLORS.text },

  /* 완료 오버레이 */
  doneBackdrop: { flex: 1, justifyContent: "center", alignItems: "center" },
  doneCard: {
    width: "80%", backgroundColor: "#fff", borderRadius: 24, alignItems: "center",
    paddingVertical: 24, paddingHorizontal: 20, shadowColor: "#000",
    shadowOpacity: 0.15, shadowRadius: 20, shadowOffset: { width: 0, height: 10 },
  },
  ring: {
    width: 120, height: 120, borderRadius: 60,
    borderWidth: 10, borderColor: COLORS.successRing, alignItems: "center", justifyContent: "center",
    marginBottom: 14,
  },
  doneEmoji: { fontSize: 42 },
  doneTitle: { fontSize: 24, fontWeight: "800", color: COLORS.text, marginTop: 2 },
  doneSub: { color: COLORS.dim, marginTop: 4, marginBottom: 12 },
  doneButtons: { flexDirection: "row", gap: 12, marginTop: 6 },
  doneBtn: { flex: 1, paddingVertical: 14, borderRadius: 14, alignItems: "center" },
  doneGhost: { backgroundColor: "#EFEFEF" },
  donePrimary: { backgroundColor: COLORS.progress },
  doneBtnText: { fontWeight: "800" },

  /* 시간 모달 */
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: "#fff", borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 16, paddingBottom: 24, paddingHorizontal: 16 },
  modalTitle: { textAlign: "center", fontSize: 18, fontWeight: "700", color: COLORS.text, marginBottom: 10 },
  pickersRow: { flexDirection: "row", justifyContent: "space-evenly" },
  pickerCol: { width: "42%", alignItems: "center" },
  pickerLabel: { color: COLORS.dim, marginBottom: 4 },
  picker: { width: "100%", height: 180 },
  modalButtons: { flexDirection: "row", justifyContent: "space-between", gap: 12, marginTop: 12 },
  modalBtn: { flex: 1, alignItems: "center", paddingVertical: 14, borderRadius: 12 },
  modalBtnText: { fontWeight: "700" },
});
