export interface Book {
  title: string;
  author: string;
  coverUrl: string;
  isbn: string;
}

export interface Member {
  id: string;
  name: string;
  photo: string | null;
  hasPin: boolean;
  isHost: boolean;
}

export interface Round {
  id: string;
  number: number;
  books: Book[];
  startDate: string;
  endDate: string | null;
}

export interface AppState {
  members: Member[];
  active: Round | null;
  archive: Round[];
  /** 진행 중인 회차의 진행률. progress[memberId][bookIndex], 100이면 읽음. */
  progress: Record<string, number[]>;
}
