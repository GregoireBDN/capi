/**
 * The securities offered before anything is typed (#1955), in this order,
 * under the name people know them by. The first five are shown: funds that
 * follow the big markets, then shares of the CAC 40. Kept by hand,
 * `ISIN|ticker|name`; each wins over its line of `catalogue.gen.ts`.
 */
export const COMMON = `
FR001400U5Q4|DCAM|Amundi PEA Monde
IE0002XZSHO1|WPEA|iShares MSCI World Swap PEA
FR0011871128|PSP5|Amundi PEA S&P 500
FR0000120271|TTE|TotalEnergies
FR0000120073|AI|Air Liquide
LU1681043599|CW8|Amundi MSCI World
FR0011871110|PUST|Amundi PEA Nasdaq-100
FR0000121014|MC|LVMH
FR0000120321|OR|L’Oréal
FR0000131104|BNP|BNP Paribas
FR0000121972|SU|Schneider Electric
NL0000235190|AIR|Airbus
`
