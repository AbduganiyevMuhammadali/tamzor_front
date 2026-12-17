export interface Xabar { id: number; type: string; title: string; message: string; duration: number; qoldi: number; boshi: number; soni: number; toxtadi: boolean }
export function xabarBer(matn: string, tur?: string, muddat?: number): void
export function useToast(): {
  toasts: Xabar[]
  remove(id: number): void
  toxtat(t: Xabar): void
  davom(t: Xabar): void
  success(title: string, message?: string): void
  error(title: string, message?: string): void
  warning(title: string, message?: string): void
  info(title: string, message?: string): void
}
