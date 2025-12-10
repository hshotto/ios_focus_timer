// 프리셋 타입 정의
export type RoutineItem = {
  type: string; // 사용자 입력: "과목명", "유산소", "휴식" 등
  name: string; // 예: "역사", "수학", "쉬는시간"
  seconds: number; // 초 단위
};

export type Preset = {
  id: string;
  name: string; // 예: "공부", "운동", "명상"
  routine: RoutineItem[]; // 루틴 배열
  createdAt: number;
};

// 집중 시간 통계
export type FocusSession = {
  id: string;
  presetId?: string;
  presetName?: string;
  duration: number; // 초 단위
  completedAt: number; // 타임스탬프
};

