/**
 * The securities offered before anything is typed (#1955), in this order,
 * under the name people know them by. The first seven are shown: funds
 * that follow the big markets, then shares of the CAC 40. Kept by hand,
 * `ISIN|ticker|name`, and `ETF` at the end for a fund; each wins over its
 * line of `catalogue.gen.ts`.
 */
export const COMMON = `
FR001400U5Q4|DCAM|Amundi PEA Monde|ETF
IE0002XZSHO1|WPEA|iShares MSCI World Swap PEA|ETF
FR0011871128|PSP5|Amundi PEA S&P 500|ETF
FR0000120073|AI|Air Liquide
FR0000121014|MC|LVMH
FR0000120271|TTE|TotalEnergies
NL0000235190|AIR|Airbus
LU1681043599|CW8|Amundi MSCI World|ETF
FR0011871110|PUST|Amundi PEA Nasdaq-100|ETF
FR0000120321|OR|L’Oréal
FR0000131104|BNP|BNP Paribas
FR0000121972|SU|Schneider Electric
`

/**
 * Well-known ones whose ticker and everyday name the register does not give:
 * the rest of the CAC 40, funds and American shares many people hold. They
 * are found right after the ones offered.
 */
export const KNOWN = `
FR0000073272|SAF|Safran
FR0000120578|SAN|Sanofi
FR0000120628|CS|Axa
FR0000125486|DG|Vinci
FR0000121667|EL|EssilorLuxottica
FR0000130809|GLE|Société Générale
FR0010208488|ENGI|Engie
FR0000052292|RMS|Hermès International
FR0000120644|BN|Danone
FR0010307819|LR|Legrand
FR0000125007|SGO|Saint-Gobain
FR0000133308|ORA|Orange
FR001400AJ45|ML|Michelin
FR0000130577|PUB|Publicis Groupe
FR0000121329|HO|Thales
FR0000124141|VIE|Veolia Environnement
FR0000121485|KER|Kering
FR0000125338|CAP|Capgemini
FR0000045072|ACA|Crédit Agricole
FR0000120693|RI|Pernod Ricard
FR0000120172|CA|Carrefour
FR0000120503|EN|Bouygues
FR0000120404|AC|Accor
FR0000131906|RNO|Renault
IE00B4L5Y983|IWDA|iShares Core MSCI World|ETF
IE00BK5BQT80|VWCE|Vanguard FTSE All-World|ETF
IE00B5BMR087|CSPX|iShares Core S&P 500|ETF
FR0011550185|ESE|BNP Paribas Easy S&P 500|ETF
FR0013412020|PAEEM|Amundi PEA Émergents|ETF
US0378331005|AAPL|Apple
US67066G1040|NVDA|Nvidia
US5949181045|MSFT|Microsoft
US0231351067|AMZN|Amazon
US02079K3059|GOOGL|Alphabet A (Google)
US30303M1027|META|Meta (Facebook)
US88160R1014|TSLA|Tesla
`
