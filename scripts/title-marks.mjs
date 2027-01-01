// The shares whose company has a mark in `simple-icons` (#1955), for
// `title-logos.mjs`: its slug, then the ISIN of each of its shares. Kept by
// hand and never matched by name: the « Hermes », « Merck », « Pandora »,
// « Fila », « Stryker », « MG » and « MAN » of the set are other companies
// than the shares of these names.

export const MARKS = `
1and1 DE0005545503
3m US88579Y1010
abb CH0012221716
abbvie US00287Y1091
accenture IE00B4BNMY34
adidas DE000A1EWWW0
adyen NL0012969182
aib IE00BF0L3536
airbnb US0090661010
airbus NL0000235190
airchina CNE1000001S0
airfrance FR001400J770
akamai US00971T1016
alibabadotcom KYG017191142 US01609W1027
amd US0079031078
americanairlines US02376R1023
americanexpress US0258161092
apple US0378331005
arm US0420682058
atandt US00206R1023
atari FR00140173Y6
atlassian US0494681010
autodesk US0527691069
autozone US0533321024
baidu KYG070341048
bankofamerica US0605051046
barclays GB0031348658
blackberry CA09228F1036
bmw DE0005190003
boeing US0970231058
bombardier CA0977518616
brenntag DE000A1DAHH0
bt GB0030913577
caixabank ES0140609019
carrefour FR0000120172
caterpillar US1491231015
cisco US17275R1023
cloudflare US18915M1071
cocacola US1912161007
coinbase US19260Q1076
commerzbank DE000CBK1001
dassaultsystemes FR0014003TT8
datadog US23804L1035
deezer FR001400AYG6
dell US24703L2025
delonghi IT0003115950
delta US2473617023
deutschebank DE0005140008
deutschetelekom DE0005557508
dhl DE0005552004
digitalocean US25402D1028
doordash US25809K1051
dropbox US26210C1045
dynatrace US2681501092
easyjet GB00B7KR2P84
ebay US2786421030
ericsson SE0000108649 SE0000108656
etsy US29786A1060
expedia US30212P3038
f5 US3156161024
fastly US31188V1008
fedex US31428X1063
ferrari NL0011585146
figma US3168411052
ford US3453708600
fortinet US34959E1091
fox US35137L1052
freenet DE000A0Z2ZZ5
fujifilm JP3814000000
fujitsu JP3818000006
garmin CH0114405324
generalmotors US37045V1008
gitlab US37637K1088
godaddy US3802371076
goldmansachs US38141G1040
google US02079K3059 US02079K1079
grab KYG4124C1096
groupon US3994732069
gsk GB00BN7SWP63
hellofresh DE000A161408
hilton US43300A2033
hitachi JP3788600009
honda JP3854600008
hp US40434L1052
hsbc GB0005405286
hubspot US4435731009
husqvarna SE0001662230 SE0001662222
intel US4581401001
intuit US4612021034
ionos DE000A3E00M1
iveco NL0015000LU4
klarna GB00BMHVL512
lenovo HK0992009065
lufthansa DE0008232125
lumen US5502411037
lyft US55087P1049
macys US55616P1049
marriott US5719032022
mastercard US57636Q1040
mcdonalds US5801351017
meituan KYG596691041
meta US30303M1027
mitsubishi JP3898400001
mongodb US60937P1066
nationalgrid GB00BDR05C01
netapp US64110D1046
netflix US64110L1061
nike US6541061031
nissan JP3672400003
nokia FI0009000681
nordicsemiconductor NO0003055501
nutanix US67059N1081
nvidia US67066G1040
okta US6792951054
orange FR0000133308
ovh FR0014005HJ9
palantir US69608A1088
paloaltonetworks US6974351057
panasonic JP3866800000
paradoxinteractive SE0008294953
paychex US7043261079
paypal US70450Y1038
pearson GB0006776081
pinterest US72352L1061
porsche DE000PAG9113 DE000PAH0038
puma DE0006969603
qt FI4000198031
qualcomm US7475251036
qualys US74758T3032
rakuten JP3967200001
raspberrypi GB00BS3DYQ52
reddit US75734B1008
remedyentertainment FI4000251897
renault FR0000131906
robinhood US7707001027
roblox US7710491033
rockwellautomation US7739031091
rollsroyce GB00B63H8491
rtl LU0061462528
ryanair IE00BYTBXV33
sage GB00B8C3BL03
samsung US7960508882
sap DE0007164600
sartorius DE0007165607
schneiderelectric FR0000121972
shell GB00BP6MXD84
shelly BG1100003166
shopify CA82509L1076
siemens DE0007236101
snowflake US8334451098
sonos US83570H1086
sony JP3435000009
southwestairlines US8447411088
spotify LU1778762911
starbucks US8552441094
stmicroelectronics NL0000226223
target US87612E1064
teamviewer DE000A2YN900
telefonica ES0178430E18
telenor NO0010063308
tesco GB00BLGZ9862
tesla US88160R1014
tomtom NL0013332471
toyota JP3633400001
trimble US8962391004
tripadvisor US8969452015
tripdotcom KYG9066F1019
trustpilot GB00BNK9TP58
tui DE000TUAG505
uber US90353T1007
ubiquiti US90353W1036
ubisoft FR0000054470
uipath US90364P1057
underarmour US9043111072 US9043112062
unilever GB00BVZK7T90
unitedairlines US9100471096
upwork US91688F1049
verizon US92343V1044
viaplay SE0012116390
visa US92826C8394
vodafone GB00BH4HKS39
volkswagen DE0007664005 DE0007664039
volvo SE0000115446 SE0000115420
westernunion US9598021098
wise SE0007277876
wizzair JE00BN574F90
xiaomi KYG9830T1067
yelp US9858171054
yubico SE0015657788
zabka LU2910446546
zalando DE000ZAL1111
zoom US98980L1017
`

/**
 * The ground and the colour of a mark that its one colour does not say: a
 * pale colour is a ground, the mark is then in ink unless said here.
 */
export const TWO_COLOURS = {
  dhl: ['#FFCC00', '#D40511'],
  mcdonalds: ['#DA291C', '#FFC72C'],
  shell: ['#FFD500', '#DD1D21'],
  sony: ['#FFFFFF', '#000000'],
  spotify: ['#191414', '#1ED760'],
  ferrari: ['#FFF200', '#111111'],
  schneiderelectric: ['#FFFFFF', '#009530'],
}

/** The marks that are a word: wider than high, they fill more of the tile. */
export const WIDE = new Set(
  'abb adyen airbus amd arm autozone cisco cocacola coinbase delonghi delta dhl easyjet ebay fedex fox fujifilm garmin goldmansachs grab gsk hilton hitachi intel intuit ionos iveco lenovo nationalgrid nokia panasonic paychex rtl samsung sap sartorius siemens sonos sony tesco tripdotcom uber visa wizzair zabka zoom'.split(
    ' ',
  ),
)
