// Ícones lucide usados pelo chat, por nome (chatFormat devolve só nomes, para ser testável sem Vue).
import {
  AlertCircle, Check, CheckCheck, Clock, FileText, Image, MapPin, Mic, Sticker, User, Video,
} from 'lucide-vue-next'

export const CHAT_ICONS = {
  image: Image, video: Video, mic: Mic, sticker: Sticker, file: FileText, 'map-pin': MapPin, user: User,
  clock: Clock, check: Check, 'check-check': CheckCheck, alert: AlertCircle,
}
export const chatIcon = name => CHAT_ICONS[name] || null
