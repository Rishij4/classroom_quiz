const TEACHER_TOKEN_KEY = 'classroom_quiz_teacher_token';
const STUDENT_TOKEN_KEY = 'classroom_quiz_student_session';

export function getTeacherToken() {
  try {
    return localStorage.getItem(TEACHER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setTeacherToken(token) {
  try {
    if (token) {
      localStorage.setItem(TEACHER_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TEACHER_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearTeacherToken() {
  setTeacherToken(null);
}

export function getStudentSession() {
  try {
    const raw = localStorage.getItem(STUDENT_TOKEN_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStudentSession(data) {
  try {
    if (data) {
      localStorage.setItem(STUDENT_TOKEN_KEY, JSON.stringify(data));
    } else {
      localStorage.removeItem(STUDENT_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearStudentSession() {
  setStudentSession(null);
}
