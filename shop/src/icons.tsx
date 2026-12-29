// Лише потрібні іконки Bootstrap Icons, вбудовані як SVG: без окремого шрифту на 130 КБ.
import List from 'bootstrap-icons/icons/list.svg?raw'
import Cart from 'bootstrap-icons/icons/cart.svg?raw'
import Person from 'bootstrap-icons/icons/person.svg?raw'
import PersonCircle from 'bootstrap-icons/icons/person-circle.svg?raw'
import BoxArrowRight from 'bootstrap-icons/icons/box-arrow-right.svg?raw'
import BoxArrowInRight from 'bootstrap-icons/icons/box-arrow-in-right.svg?raw'
import TelephoneFill from 'bootstrap-icons/icons/telephone-fill.svg?raw'
import EnvelopeFill from 'bootstrap-icons/icons/envelope-fill.svg?raw'
import Instagram from 'bootstrap-icons/icons/instagram.svg?raw'
import StarFill from 'bootstrap-icons/icons/star-fill.svg?raw'
import Percent from 'bootstrap-icons/icons/percent.svg?raw'
import TrophyFill from 'bootstrap-icons/icons/trophy-fill.svg?raw'
import FunnelFill from 'bootstrap-icons/icons/funnel-fill.svg?raw'
import BookmarkCheck from 'bootstrap-icons/icons/bookmark-check.svg?raw'
import FilterCircle from 'bootstrap-icons/icons/filter-circle.svg?raw'
import ShopWindow from 'bootstrap-icons/icons/shop-window.svg?raw'
import Cart3 from 'bootstrap-icons/icons/cart3.svg?raw'
import PersonFill from 'bootstrap-icons/icons/person-fill.svg?raw'
import CartPlus from 'bootstrap-icons/icons/cart-plus.svg?raw'
import ArrowLeft from 'bootstrap-icons/icons/arrow-left.svg?raw'
import TrashFill from 'bootstrap-icons/icons/trash-fill.svg?raw'
import Book from 'bootstrap-icons/icons/book.svg?raw'
import CreditCard from 'bootstrap-icons/icons/credit-card.svg?raw'
import Plus from 'bootstrap-icons/icons/plus.svg?raw'
import PencilSquare from 'bootstrap-icons/icons/pencil-square.svg?raw'
import EyeFill from 'bootstrap-icons/icons/eye-fill.svg?raw'
import CheckCircle from 'bootstrap-icons/icons/check-circle.svg?raw'
import CheckCircleFill from 'bootstrap-icons/icons/check-circle-fill.svg?raw'
import ExclamationCircle from 'bootstrap-icons/icons/exclamation-circle.svg?raw'
import House from 'bootstrap-icons/icons/house.svg?raw'
import Shop from 'bootstrap-icons/icons/shop.svg?raw'
import InfoCircle from 'bootstrap-icons/icons/info-circle.svg?raw'
import Tags from 'bootstrap-icons/icons/tags.svg?raw'
import BoxSeam from 'bootstrap-icons/icons/box-seam.svg?raw'
import Receipt from 'bootstrap-icons/icons/receipt.svg?raw'
import ChevronLeft from 'bootstrap-icons/icons/chevron-left.svg?raw'
import ChevronRight from 'bootstrap-icons/icons/chevron-right.svg?raw'
import XLg from 'bootstrap-icons/icons/x-lg.svg?raw'
import TypeBold from 'bootstrap-icons/icons/type-bold.svg?raw'
import TypeItalic from 'bootstrap-icons/icons/type-italic.svg?raw'
import TypeUnderline from 'bootstrap-icons/icons/type-underline.svg?raw'
import ListUl from 'bootstrap-icons/icons/list-ul.svg?raw'
import ListOl from 'bootstrap-icons/icons/list-ol.svg?raw'
import Eraser from 'bootstrap-icons/icons/eraser.svg?raw'
import CaretDownFill from 'bootstrap-icons/icons/caret-down-fill.svg?raw'
import ArrowUp from 'bootstrap-icons/icons/arrow-up.svg?raw'
import ArrowDown from 'bootstrap-icons/icons/arrow-down.svg?raw'
import EyeSlashFill from 'bootstrap-icons/icons/eye-slash-fill.svg?raw'
import Link45deg from 'bootstrap-icons/icons/link-45deg.svg?raw'
import Palette from 'bootstrap-icons/icons/palette.svg?raw'
import TypeH3 from 'bootstrap-icons/icons/type-h3.svg?raw'
import FileEarmarkText from 'bootstrap-icons/icons/file-earmark-text.svg?raw'
import Phone from 'bootstrap-icons/icons/phone.svg?raw'
import Display from 'bootstrap-icons/icons/display.svg?raw'
import MegaphoneFill from 'bootstrap-icons/icons/megaphone-fill.svg?raw'
import Key from 'bootstrap-icons/icons/key.svg?raw'
import CaretUpFill from 'bootstrap-icons/icons/caret-up-fill.svg?raw'

const ICONS = {
  'arrow-up': ArrowUp,
  'arrow-down': ArrowDown,
  'eye-slash-fill': EyeSlashFill,
  'link-45deg': Link45deg,
  'palette': Palette,
  'type-h3': TypeH3,
  'file-earmark-text': FileEarmarkText,
  'phone': Phone,
  'display': Display,
  'megaphone-fill': MegaphoneFill,
  'key': Key,
  'list': List,
  'cart': Cart,
  'person': Person,
  'person-circle': PersonCircle,
  'box-arrow-right': BoxArrowRight,
  'box-arrow-in-right': BoxArrowInRight,
  'telephone-fill': TelephoneFill,
  'envelope-fill': EnvelopeFill,
  'instagram': Instagram,
  'star-fill': StarFill,
  'percent': Percent,
  'trophy-fill': TrophyFill,
  'funnel-fill': FunnelFill,
  'bookmark-check': BookmarkCheck,
  'filter-circle': FilterCircle,
  'shop-window': ShopWindow,
  'cart3': Cart3,
  'person-fill': PersonFill,
  'cart-plus': CartPlus,
  'arrow-left': ArrowLeft,
  'trash-fill': TrashFill,
  'book': Book,
  'credit-card': CreditCard,
  'plus': Plus,
  'pencil-square': PencilSquare,
  'eye-fill': EyeFill,
  'check-circle': CheckCircle,
  'check-circle-fill': CheckCircleFill,
  'exclamation-circle': ExclamationCircle,
  'house': House,
  'shop': Shop,
  'info-circle': InfoCircle,
  'tags': Tags,
  'box-seam': BoxSeam,
  'receipt': Receipt,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'x-lg': XLg,
  'type-bold': TypeBold,
  'type-italic': TypeItalic,
  'type-underline': TypeUnderline,
  'list-ul': ListUl,
  'list-ol': ListOl,
  'eraser': Eraser,
  'caret-down-fill': CaretDownFill,
  'caret-up-fill': CaretUpFill,
}
export type IconName = keyof typeof ICONS

export const Icon = ({ name, className = '' }: { name: IconName; className?: string }) => (
  <span className={`bi ${className}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
)
