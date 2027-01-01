import type { CryptoPlaceLogo } from '@capi/shared/crypto-places'
import binance from '../../assets/crypto-places/binance.png'
import bitbox from '../../assets/crypto-places/bitbox.png'
import bitget from '../../assets/crypto-places/bitget.png'
import bitstamp from '../../assets/crypto-places/bitstamp.png'
import bybit from '../../assets/crypto-places/bybit.png'
import coinbase from '../../assets/crypto-places/coinbase.png'
import cryptoCom from '../../assets/crypto-places/crypto-com.png'
import exodus from '../../assets/crypto-places/exodus.png'
import gateIo from '../../assets/crypto-places/gate-io.png'
import gemini from '../../assets/crypto-places/gemini.png'
import kraken from '../../assets/crypto-places/kraken.png'
import kucoin from '../../assets/crypto-places/kucoin.png'
import ledger from '../../assets/crypto-places/ledger.png'
import metamask from '../../assets/crypto-places/metamask.png'
import okx from '../../assets/crypto-places/okx.png'
import phantom from '../../assets/crypto-places/phantom.png'
import rabby from '../../assets/crypto-places/rabby.png'
import rainbow from '../../assets/crypto-places/rainbow.png'
import safe from '../../assets/crypto-places/safe.png'
import swissborg from '../../assets/crypto-places/swissborg.png'
import trezor from '../../assets/crypto-places/trezor.png'
import trust from '../../assets/crypto-places/trust.png'
import zengo from '../../assets/crypto-places/zengo.png'

/**
 * The platforms' and the wallets' logos the app carries
 * (`assets/crypto-places/`), by the name the rule gives (#1954).
 */
export const PLACE_LOGOS: Record<CryptoPlaceLogo, number> = {
  binance,
  bitbox,
  bitget,
  bitstamp,
  bybit,
  coinbase,
  'crypto-com': cryptoCom,
  exodus,
  'gate-io': gateIo,
  gemini,
  kraken,
  kucoin,
  ledger,
  metamask,
  okx,
  phantom,
  rabby,
  rainbow,
  safe,
  swissborg,
  trezor,
  trust,
  zengo,
}
