// Server-side snapshot of card rarities + booster pools, generated
// from src/game/cards.ts so sell values and pack rolls are
// validated/rolled consistently, never trusted from the client.
// Regenerate when the card pool changes (rarities or new printings).
// Pool: 372 printings (255 through Emberloft + 117 Ascended
// Celebrations: 93 artTier + 24 evolution bases).

export const CARD_RARITY: Record<string, string> = {
  "aelder-0001": "Common",
  "aelder-0002": "Ultra Rare",
  "aelder-0003": "Ultra Rare",
  "aelder-0004": "Common",
  "aelder-0005": "Uncommon",
  "aelder-0006": "Common",
  "aelder-0007": "Common",
  "aelder-0008": "Uncommon",
  "aelder-0009": "Rare",
  "aelder-0010": "Common",
  "aelder-0011": "Uncommon",
  "aelder-0012": "Ultra Rare",
  "aelder-0013": "Ultra Rare",
  "aelder-0014": "Rare",
  "aelder-0015": "Common",
  "aelder-0016": "Uncommon",
  "aelder-0017": "Rare",
  "aelder-0018": "Common",
  "aelder-0019": "Uncommon",
  "aelder-0020": "Ultra Rare",
  "aelder-0021": "Ultra Rare",
  "aelder-0022": "Ultra Rare",
  "aelder-0023": "Rare",
  "aelder-0024": "Common",
  "aelder-0025": "Uncommon",
  "aelder-0026": "Common",
  "aelder-0027": "Rare",
  "aelder-0028": "Common",
  "aelder-0029": "Uncommon",
  "aelder-0030": "Ultra Rare",
  "aelder-0031": "Ultra Rare",
  "aelder-0032": "Rare",
  "aelder-0033": "Uncommon",
  "aelder-0034": "Rare",
  "aelder-0035": "Ultra Rare",
  "aelder-0036": "Ultra Rare",
  "aelder-0037": "Ultra Rare",
  "aelder-0038": "Common",
  "aelder-0039": "Rare",
  "aelder-0040": "Common",
  "aelder-0041": "Uncommon",
  "aelder-0042": "Ultra Rare",
  "aelder-0043": "Common",
  "aelder-0044": "Rare",
  "aelder-0045": "Common",
  "aelder-0046": "Ultra Rare",
  "aelder-0047": "Common",
  "aelder-0048": "Uncommon",
  "aelder-0049": "Ultra Rare",
  "aelder-0050": "Common",
  "aelder-0051": "Common",
  "aelder-0052": "Ultra Rare",
  "aelder-0053": "Common",
  "aelder-0054": "Ultra Rare",
  "aelder-0055": "Common",
  "aelder-0056": "Ultra Rare",
  "aelder-0057": "Ultra Rare",
  "aelder-0058": "Common",
  "aelder-0059": "Uncommon",
  "aelder-0060": "Ultra Rare",
  "aelder-0061": "Rare",
  "aelder-0062": "Common",
  "aelder-0063": "Common",
  "aelder-0064": "Rare",
  "aelder-0065": "Common",
  "aelder-0066": "Uncommon",
  "aelder-0067": "Ultra Rare",
  "aelder-0068": "Common",
  "aelder-0069": "Ultra Rare",
  "aelder-0070": "Common",
  "aelder-0071": "Ultra Rare",
  "aelder-0072": "Common",
  "aelder-0073": "Ultra Rare",
  "aelder-0074": "Common",
  "aelder-0075": "Uncommon",
  "aelder-0076": "Common",
  "aelder-0077": "Uncommon",
  "aelder-0078": "Ultra Rare",
  "aelder-0079": "Common",
  "aelder-0080": "Rare",
  "aelder-0081": "Ultra Rare",
  "aelder-0082": "Common",
  "aelder-0083": "Common",
  "aelder-0084": "Rare",
  "aelder-0085": "Common",
  "aelder-0086": "Uncommon",
  "aelder-0087": "Common",
  "aelder-0088": "Uncommon",
  "aelder-0089": "Common",
  "aelder-0090": "Uncommon",
  "aelder-0091": "Rare",
  "aelder-0092": "Common",
  "aelder-0093": "Rare",
  "aelder-0094": "Common",
  "aelder-0095": "Uncommon",
  "aelder-0096": "Rare",
  "aelder-0097": "Common",
  "aelder-0098": "Uncommon",
  "aelder-0099": "Rare",
  "aelder-0100": "Rare",
  "aelder-0101": "Common",
  "aelder-0102": "Ultra Rare",
  "aelder-0103": "Ultra Rare",
  "aelder-0104": "Common",
  "aelder-0105": "Ultra Rare",
  "aelder-0106": "Common",
  "aelder-0107": "Uncommon",
  "aelder-0108": "Common",
  "aelder-0109": "Uncommon",
  "aelder-0110": "Uncommon",
  "aelder-0111": "Common",
  "aelder-0112": "Uncommon",
  "aelder-0113": "Common",
  "aelder-0114": "Common",
  "aelder-0115": "Rare",
  "aelder-0116": "Common",
  "aelder-0117": "Common",
  "aelder-0118": "Rare",
  "aelder-0119": "Uncommon",
  "aelder-0120": "Uncommon",
  "aelder-0121": "Uncommon",
  "aelder-0122": "Common",
  "aelder-0123": "Common",
  "aelder-0124": "Uncommon",
  "aelder-0125": "Common",
  "aelder-0126": "Uncommon",
  "aelder-0127": "Common",
  "aelder-0128": "Common",
  "aelder-0129": "Rare",
  "aelder-0130": "Ultra Rare",
  "aelder-0131": "Ultra Rare",
  "aelder-0132": "Ultra Rare",
  "aelder-0133": "Rare",
  "aelder-0134": "Rare",
  "aelder-0135": "Common",
  "aelder-0136": "Uncommon",
  "aelder-0137": "Common",
  "aelder-0138": "Uncommon",
  "aelder-0139": "Common",
  "aelder-0140": "Common",
  "aelder-0141": "Rare",
  "aelder-0142": "Common",
  "aelder-0143": "Ultra Rare",
  "aelder-0144": "Common",
  "aelder-0145": "Ultra Rare",
  "aelder-0146": "Common",
  "aelder-0147": "Uncommon",
  "aelder-0148": "Ultra Rare",
  "aelder-0149": "Rare",
  "aelder-0150": "Common",
  "aelder-0151": "Rare",
  "aelder-0152": "Ultra Rare",
  "aelder-0153": "Common",
  "aelder-0154": "Ultra Rare",
  "aelder-0155": "Common",
  "aelder-0156": "Rare",
  "aelder-0157": "Common",
  "aelder-0158": "Common",
  "aelder-0159": "Uncommon",
  "aelder-0160": "Common",
  "aelder-0161": "Common",
  "aelder-0162": "Uncommon",
  "aelder-0163": "Rare",
  "aelder-0164": "Common",
  "aelder-0165": "Common",
  "aelder-0166": "Uncommon",
  "aelder-0167": "Uncommon",
  "aelder-0168": "Common",
  "aelder-0169": "Rare",
  "aelder-0170": "Uncommon",
  "aelder-0171": "Gilded Hyper Rare",
  "aelder-0172": "Gilded Hyper Rare",
  "aelder-0173": "Gilded Hyper Rare",
  "aelder-0174": "Gilded Hyper Rare",
  "aelder-0175": "Gilded Hyper Rare",
  "aelder-0176": "Gilded Hyper Rare",
  "aelder-0177": "Gilded Hyper Rare",
  "aelder-0178": "Gilded Hyper Rare",
  "aelder-0179": "Gilded Hyper Rare",
  "aelder-0180": "Gilded Hyper Rare",
  "aelder-0181": "Gilded Hyper Rare",
  "aelder-0182": "Gilded Hyper Rare",
  "aelder-0183": "Gilded Hyper Rare",
  "aelder-0184": "Gilded Hyper Rare",
  "aelder-0185": "Gilded Hyper Rare",
  "aelder-0186": "Gilded Hyper Rare",
  "aelder-0187": "Gilded Hyper Rare",
  "aelder-0188": "Gilded Hyper Rare",
  "aelder-0189": "Gilded Hyper Rare",
  "aelder-0190": "Gilded Hyper Rare",
  "aelder-0191": "Gilded Hyper Rare",
  "aelder-0192": "Gilded Hyper Rare",
  "aelder-0193": "Gilded Hyper Rare",
  "aelder-0194": "Gilded Hyper Rare",
  "aelder-0195": "Gilded Hyper Rare",
  "aelder-0196": "Gilded Hyper Rare",
  "aelder-0197": "Gilded Hyper Rare",
  "aelder-0198": "Gilded Hyper Rare",
  "aelder-0199": "Gilded Hyper Rare",
  "aelder-0200": "Gilded Hyper Rare",
  "aelder-0201": "Gilded Hyper Rare",
  "aelder-0202": "Gilded Hyper Rare",
  "aelder-0203": "Gilded Hyper Rare",
  "aelder-0204": "Gilded Hyper Rare",
  "aelder-0205": "Gilded Hyper Rare",
  "aelder-0206": "Uncommon",
  "aelder-0207": "Rare",
  "aelder-0208": "Rare",
  "aelder-0209": "Uncommon",
  "aelder-0210": "Uncommon",
  "aelder-0211": "Uncommon",
  "aelder-0212": "Uncommon",
  "aelder-0213": "Common",
  "aelder-0214": "Common",
  "aelder-0215": "Uncommon",
  "aelder-0216": "Common",
  "aelder-0217": "Common",
  "aelder-0218": "Common",
  "aelder-0219": "Common",
  "aelder-0220": "Uncommon",
  "aelder-0221": "Common",
  "aelder-0222": "Uncommon",
  "aelder-0223": "Ultra Rare",
  "aelder-0224": "Uncommon",
  "aelder-0225": "Uncommon",
  "aelder-0226": "Common",
  "aelder-0227": "Uncommon",
  "aelder-0228": "Rare",
  "aelder-0229": "Common",
  "aelder-0230": "Uncommon",
  "aelder-0231": "Uncommon",
  "aelder-0232": "Uncommon",
  "aelder-0233": "Ultra Rare",
  "aelder-0234": "Common",
  "aelder-0235": "Uncommon",
  "aelder-0236": "Uncommon",
  "aelder-0237": "Uncommon",
  "aelder-0238": "Uncommon",
  "aelder-0239": "Uncommon",
  "aelder-0240": "Rare",
  "aelder-0241": "Uncommon",
  "aelder-0242": "Uncommon",
  "aelder-0243": "Uncommon",
  "aelder-0244": "Common",
  "aelder-0245": "Common",
  "aelder-0246": "Common",
  "aelder-0247": "Uncommon",
  "aelder-0248": "Common",
  "aelder-0249": "Common",
  "aelder-0250": "Common",
  "aelder-0251": "Uncommon",
  "aelder-0252": "Common",
  "aelder-0253": "Common",
  "aelder-0254": "Uncommon",
  "aelder-0255": "Common",
  "aelder-0256": "Common",
  "aelder-0257": "Uncommon",
  "aelder-0258": "Common",
  "aelder-0259": "Common",
  "aelder-0260": "Uncommon",
  "aelder-0261": "Rare",
  "aelder-0262": "Ultra Rare",
  "aelder-0263": "Rare",
  "aelder-0264": "Common",
  "aelder-0265": "Uncommon",
  "aelder-0266": "Ultra Rare",
  "aelder-0267": "Ultra Rare",
  "aelder-0268": "Illustrated Rare",
  "aelder-0269": "Illustrated Rare",
  "aelder-0270": "Illustrated Rare",
  "aelder-0271": "Illustrated Rare",
  "aelder-0272": "Illustrated Rare",
  "aelder-0273": "Illustrated Rare",
  "aelder-0274": "Illustrated Rare",
  "aelder-0275": "Illustrated Rare",
  "aelder-0276": "Illustrated Rare",
  "aelder-0277": "Illustrated Rare",
  "aelder-0278": "Illustrated Rare",
  "aelder-0279": "Illustrated Rare",
  "aelder-0280": "Illustrated Rare",
  "aelder-0281": "Illustrated Rare",
  "aelder-0282": "Illustrated Rare",
  "aelder-0283": "Illustrated Rare",
  "aelder-0284": "Illustrated Rare",
  "aelder-0285": "Illustrated Rare",
  "aelder-0286": "Special Illustrated Rare",
  "aelder-0287": "Special Illustrated Rare",
  "aelder-0288": "Special Illustrated Rare",
  "aelder-0289": "Special Illustrated Rare",
  "aelder-0290": "Special Illustrated Rare",
  "aelder-0291": "Special Illustrated Rare",
  "aelder-0292": "Special Illustrated Rare",
  "aelder-0293": "Special Illustrated Rare",
  "aelder-0294": "Special Illustrated Rare",
  "aelder-0295": "Special Illustrated Rare",
  "aelder-0296": "Visionary Rare",
  "aelder-0297": "Visionary Rare",
  "aelder-0298": "Prism Rare",
  "aelder-0299": "Prism Rare",
  "aelder-0300": "Prism Rare",
  "aelder-0301": "Heritage Collection",
  "aelder-0302": "Heritage Collection",
  "aelder-0303": "Heritage Collection",
  "aelder-0304": "Heritage Collection",
  "aelder-0305": "Heritage Collection",
  "aelder-0306": "Heritage Collection",
  "aelder-0307": "Heritage Collection",
  "aelder-0308": "Heritage Collection",
  "aelder-0309": "Heritage Collection",
  "aelder-0310": "Heritage Collection",
  "aelder-0311": "Heritage Collection",
  "aelder-0312": "Heritage Collection",
  "aelder-0313": "Heritage Collection",
  "aelder-0314": "Heritage Collection",
  "aelder-0315": "Heritage Collection",
  "aelder-0316": "Heritage Collection",
  "aelder-0317": "Heritage Collection",
  "aelder-0318": "Heritage Collection",
  "aelder-0319": "Heritage Collection",
  "aelder-0320": "Heritage Collection",
  "aelder-0321": "Heritage Collection",
  "aelder-0322": "Heritage Collection",
  "aelder-0323": "Heritage Collection",
  "aelder-0324": "Heritage Collection",
  "aelder-0325": "Heritage Collection",
  "aelder-0326": "Heritage Collection",
  "aelder-0327": "Heritage Collection",
  "aelder-0328": "Heritage Collection",
  "aelder-0329": "Heritage Collection",
  "aelder-0330": "Heritage Collection",
  "aelder-0331": "Celebration Rare",
  "aelder-0332": "Celebration Rare",
  "aelder-0333": "Celebration Rare",
  "aelder-0334": "Celebration Rare",
  "aelder-0335": "Celebration Rare",
  "aelder-0336": "Celebration Rare",
  "aelder-0337": "Celebration Rare",
  "aelder-0338": "Celebration Rare",
  "aelder-0339": "Celebration Rare",
  "aelder-0340": "Celebration Rare",
  "aelder-0341": "Celebration Rare",
  "aelder-0342": "Celebration Rare",
  "aelder-0343": "Celebration Rare",
  "aelder-0344": "Celebration Rare",
  "aelder-0345": "Celebration Rare",
  "aelder-0346": "Celebration Rare",
  "aelder-0347": "Celebration Rare",
  "aelder-0348": "Celebration Rare",
  "aelder-0349": "Celebration Rare",
  "aelder-0350": "Celebration Rare",
  "aelder-0351": "Celebration Rare",
  "aelder-0352": "Celebration Rare",
  "aelder-0353": "Celebration Rare",
  "aelder-0354": "Celebration Rare",
  "aelder-0355": "Celebration Rare",
  "aelder-0356": "Celebration Rare",
  "aelder-0357": "Celebration Rare",
  "aelder-0358": "Celebration Rare",
  "aelder-0359": "Celebration Rare",
  "aelder-0360": "Celebration Rare",
  "aelder-0361": "Uncommon",
  "aelder-0362": "Rare",
  "aelder-0363": "Uncommon",
  "aelder-0364": "Rare",
  "aelder-0365": "Common",
  "aelder-0366": "Common",
  "aelder-0367": "Common",
  "aelder-0368": "Common",
  "aelder-0369": "Common",
  "aelder-0370": "Common",
  "aelder-0371": "Common",
  "aelder-0372": "Common"
};

export const PACK_POOL: Record<string, string[]> = {"Common":["aelder-0001","aelder-0004","aelder-0006","aelder-0007","aelder-0010","aelder-0015","aelder-0018","aelder-0024","aelder-0026","aelder-0028","aelder-0038","aelder-0040","aelder-0043","aelder-0045","aelder-0047","aelder-0050","aelder-0051","aelder-0053","aelder-0055","aelder-0058","aelder-0062","aelder-0063","aelder-0065","aelder-0068","aelder-0070","aelder-0072","aelder-0074","aelder-0076","aelder-0079","aelder-0082","aelder-0083","aelder-0085","aelder-0087","aelder-0089","aelder-0092","aelder-0094","aelder-0097","aelder-0101","aelder-0104","aelder-0106","aelder-0108","aelder-0111","aelder-0113","aelder-0114","aelder-0116","aelder-0117","aelder-0122","aelder-0123","aelder-0125","aelder-0127","aelder-0128","aelder-0135","aelder-0137","aelder-0139","aelder-0140","aelder-0142","aelder-0144","aelder-0146","aelder-0150","aelder-0153","aelder-0155","aelder-0157","aelder-0158","aelder-0160","aelder-0161","aelder-0164","aelder-0165","aelder-0168","aelder-0213","aelder-0214","aelder-0216","aelder-0217","aelder-0218","aelder-0219","aelder-0221","aelder-0226","aelder-0229","aelder-0234"],"Uncommon":["aelder-0005","aelder-0008","aelder-0011","aelder-0016","aelder-0019","aelder-0025","aelder-0029","aelder-0033","aelder-0041","aelder-0048","aelder-0059","aelder-0066","aelder-0075","aelder-0077","aelder-0086","aelder-0088","aelder-0090","aelder-0095","aelder-0098","aelder-0107","aelder-0109","aelder-0110","aelder-0112","aelder-0119","aelder-0120","aelder-0121","aelder-0124","aelder-0126","aelder-0136","aelder-0138","aelder-0147","aelder-0159","aelder-0162","aelder-0166","aelder-0167","aelder-0170","aelder-0206","aelder-0209","aelder-0210","aelder-0211","aelder-0212","aelder-0215","aelder-0220","aelder-0222","aelder-0224","aelder-0225","aelder-0227","aelder-0230","aelder-0231","aelder-0232","aelder-0235","aelder-0236","aelder-0237","aelder-0238","aelder-0239","aelder-0241","aelder-0242","aelder-0243","aelder-0361","aelder-0363"],"Rare":["aelder-0009","aelder-0014","aelder-0017","aelder-0023","aelder-0027","aelder-0032","aelder-0034","aelder-0039","aelder-0044","aelder-0061","aelder-0064","aelder-0080","aelder-0084","aelder-0091","aelder-0093","aelder-0096","aelder-0099","aelder-0100","aelder-0115","aelder-0118","aelder-0129","aelder-0133","aelder-0134","aelder-0141","aelder-0149","aelder-0151","aelder-0156","aelder-0163","aelder-0169","aelder-0207","aelder-0208","aelder-0228","aelder-0240","aelder-0362","aelder-0364"],"Ultra":["aelder-0002","aelder-0003","aelder-0012","aelder-0013","aelder-0020","aelder-0021","aelder-0022","aelder-0030","aelder-0031","aelder-0035","aelder-0036","aelder-0037","aelder-0042","aelder-0046","aelder-0049","aelder-0052","aelder-0054","aelder-0056","aelder-0057","aelder-0060","aelder-0067","aelder-0069","aelder-0071","aelder-0073","aelder-0078","aelder-0081","aelder-0102","aelder-0103","aelder-0105","aelder-0130","aelder-0131","aelder-0132","aelder-0143","aelder-0145","aelder-0148","aelder-0152","aelder-0154","aelder-0223","aelder-0233"],"Gold":["aelder-0171","aelder-0172","aelder-0173","aelder-0174","aelder-0175","aelder-0176","aelder-0177","aelder-0178","aelder-0179","aelder-0180","aelder-0181","aelder-0182","aelder-0183","aelder-0184","aelder-0185","aelder-0186","aelder-0187","aelder-0188","aelder-0189","aelder-0190","aelder-0191","aelder-0192","aelder-0193","aelder-0194","aelder-0195","aelder-0196","aelder-0197","aelder-0198","aelder-0199","aelder-0200","aelder-0201","aelder-0202","aelder-0203","aelder-0204","aelder-0205"],"Reagent":["aelder-0365","aelder-0366","aelder-0367","aelder-0368","aelder-0369","aelder-0370","aelder-0371","aelder-0372"]};

export const STILLFIST_PACK_POOL: Record<string, string[]> = {"Common":["aelder-0097","aelder-0101","aelder-0104","aelder-0106","aelder-0108","aelder-0111","aelder-0113","aelder-0114","aelder-0116","aelder-0117","aelder-0122","aelder-0123","aelder-0125","aelder-0127","aelder-0128"],"Uncommon":["aelder-0098","aelder-0107","aelder-0109","aelder-0110","aelder-0112","aelder-0119","aelder-0120","aelder-0121","aelder-0124","aelder-0126","aelder-0227","aelder-0231","aelder-0242"],"Rare":["aelder-0099","aelder-0100","aelder-0115","aelder-0118","aelder-0129","aelder-0228"],"Ultra":["aelder-0102","aelder-0103","aelder-0105","aelder-0130","aelder-0131"],"Gold":["aelder-0195","aelder-0196","aelder-0197","aelder-0198","aelder-0199"],"Reagent":["aelder-0369","aelder-0370"]};

// Emberloft Pack: Ember + Mundane-flying new printings in
// creature/Duelist slots, Brimstone Ash in the Reagent slot,
// same odds.
export const EMBERLOFT_PACK_POOL: Record<string, string[]> = {"Common":["aelder-0135","aelder-0137","aelder-0139","aelder-0140","aelder-0142","aelder-0144","aelder-0146","aelder-0150","aelder-0153","aelder-0155","aelder-0157","aelder-0158","aelder-0160","aelder-0161","aelder-0164","aelder-0165","aelder-0168","aelder-0229"],"Uncommon":["aelder-0136","aelder-0138","aelder-0147","aelder-0159","aelder-0162","aelder-0166","aelder-0167","aelder-0170","aelder-0243","aelder-0237","aelder-0230"],"Rare":["aelder-0133","aelder-0134","aelder-0141","aelder-0149","aelder-0151","aelder-0156","aelder-0163","aelder-0169"],"Ultra":["aelder-0143","aelder-0145","aelder-0148","aelder-0152","aelder-0154"],"Gold":["aelder-0201","aelder-0202","aelder-0203","aelder-0204","aelder-0205"],"Reagent":["aelder-0366"]};

export const SELL_VALUE: Record<string, number> = {
  Common: 1, Uncommon: 2, Rare: 6, "Ultra Rare": 30, "Gilded Hyper Rare": 150,
  // Thirtieth Celebration rarity names (tier value below is authoritative;
  // these keep rarity-keyed lookups correct if a printing carries one).
  "Celebration Rare": 6, "Illustrated Rare": 15, Classic: 20, "Heritage Collection": 20, SIR: 40,
  "Special Illustrated Rare": 40, Futuristic: 80, "Visionary Rare": 80, RGB: 300, "Prism Rare": 300,
};

export const PACK_PRICE = 60;

// Gold chase odds per pack: 1 in 100,000. Single source of truth —
// the client rollPack in cards.ts imports this same constant.
export const GOLD_CHASE_RATE = 0.00001;

// Same slot mix as the client rollPack: 5 Common, 3 Uncommon,
// 1 Basic Reagent, chase slot GOLD_CHASE_RATE gold / 30% Ultra /
// the rest Rare.
function rollFromPool(pool: Record<string, string[]>, rng: () => number): string[] {
  const pick = (arr: string[] | undefined) => arr?.[Math.floor(rng() * arr.length)] ?? "aelder-0043";
  const pack: string[] = [];
  for (let i = 0; i < 5; i++) pack.push(pick(pool.Common));
  for (let i = 0; i < 3; i++) pack.push(pick(pool.Uncommon));
  pack.push(pick(pool.Reagent));
  const roll = rng();
  if (roll < GOLD_CHASE_RATE) pack.push(pick(pool.Gold));
  else if (roll < GOLD_CHASE_RATE + 0.30) pack.push(pick(pool.Ultra));
  else pack.push(pick(pool.Rare));
  return pack;
}
export function rollPackServer(rng: () => number = Math.random): string[] {
  return rollFromPool(PACK_POOL, rng);
}
// Stillfist Pack: Arcane/War new printings in creature slots,
// Arcane/War Basic Reagent in the Reagent slot, same odds.
export function rollStillfistPackServer(rng: () => number = Math.random): string[] {
  return rollFromPool(STILLFIST_PACK_POOL, rng);
}

// Emberloft Pack roll (see EMBERLOFT_PACK_POOL above).
export function rollEmberloftPackServer(rng: () => number = Math.random): string[] {
  return rollFromPool(EMBERLOFT_PACK_POOL, rng);
}

// ---- Thirtieth Celebration pack ----
// 100 Club Coins, 10 cards, all full-art celebration printings.
// Contract with cards.ts: each of the 93 celebration printings carries
// CardDef.artTier; evolution bases and every other card have NO
// artTier and stay in the regular pool normally. The pool is built
// from the live card list (buildCelebrationPool) rather than snapshotted
// here, so this file never needs the 93 ids duplicated — and a
// artTier card can never leak into a regular/city pool built below.
export type ArtTier = "Illustrated" | "Special Illustrated" | "Visionary" | "Heritage" | "Celebration" | "Prism";
export const ART_TIERS: readonly ArtTier[] = ["Celebration", "Illustrated", "Heritage", "Special Illustrated", "Visionary", "Prism"];
export const ART_TIER_LABEL: Record<ArtTier, string> = {
  Celebration: "Celebration Rare",
  Illustrated: "Illustrated Rare",
  Heritage: "Heritage Collection",
  "Special Illustrated": "Special Illustrated Rare",
  Visionary: "Visionary Rare",
  Prism: "Prism Rare",
};
export const CELEBRATION_PACK_PRICE = 100;
export const CELEBRATION_PACK_SIZE = 10;
// Sell-beyond-4 values by tier (copies beyond 4 owned, deck copies kept).
export const CELEBRATION_SELL_VALUE: Record<ArtTier, number> = {
  Celebration: 6, Illustrated: 15, Heritage: 20, "Special Illustrated": 40, Visionary: 80, Prism: 300,
};
// Slot odds, one entry per slot (10). Within a tier the pick is
// uniform over that tier's printings. Expected per pack: 1 Forest Strider,
// 5.075 IR, 2.85 Classic, 0.95 SIR, 0.12 FUR, 0.005 RGB (RGB is
// about 1 in 200 packs; a specific color about 1 in 600).
export const CELEBRATION_PACK_SLOTS: readonly (readonly { tier: ArtTier; rate: number }[])[] = [
  [{ tier: "Celebration", rate: 1 }],
  ...Array.from({ length: 5 }, () => [
    { tier: "Illustrated" as ArtTier, rate: 0.70 },
    { tier: "Heritage" as ArtTier, rate: 0.30 },
  ]),
  ...Array.from({ length: 3 }, () => [
    { tier: "Illustrated" as ArtTier, rate: 0.50 },
    { tier: "Heritage" as ArtTier, rate: 0.35 },
    { tier: "Special Illustrated" as ArtTier, rate: 0.15 },
  ]),
  [
    { tier: "Special Illustrated", rate: 0.50 },
    { tier: "Heritage", rate: 0.30 },
    { tier: "Visionary", rate: 0.12 },
    { tier: "Illustrated", rate: 0.075 },
    { tier: "Prism", rate: 0.005 },
  ],
];

export interface CelebrationCardLike {
  id: string;
  rarity?: string;
  sub?: string;
  artTier?: string;
}
export function isArtTier(v: unknown): v is ArtTier {
  return typeof v === "string" && (ART_TIERS as readonly string[]).includes(v);
}
export function artTierOf(card: CelebrationCardLike | null | undefined): ArtTier | null {
  return card && isArtTier(card.artTier) ? card.artTier : null;
}
export function isCelebrationCard(card: CelebrationCardLike | null | undefined): boolean {
  return artTierOf(card) !== null;
}
// Sell value for one printing: artTier wins over rarity, always.
export function sellValueFor(card: CelebrationCardLike): number {
  const tier = artTierOf(card);
  if (tier) return CELEBRATION_SELL_VALUE[tier];
  return SELL_VALUE[card.rarity ?? ""] ?? 0;
}

export type CelebrationPool = Record<ArtTier, string[]>;
export function buildCelebrationPool(cards: readonly CelebrationCardLike[]): CelebrationPool {
  const pool: CelebrationPool = { Celebration: [], Illustrated: [], Heritage: [], "Special Illustrated": [], Visionary: [], Prism: [] };
  for (const c of cards) {
    const tier = artTierOf(c);
    if (tier) pool[tier].push(c.id);
  }
  return pool;
}
export function celebrationPoolComplete(pool: CelebrationPool): boolean {
  return ART_TIERS.every((t) => pool[t].length > 0);
}

export function rollCelebrationPack(pool: CelebrationPool, rng: () => number = Math.random): string[] {
  if (!celebrationPoolComplete(pool)) {
    const missing = ART_TIERS.filter((t) => pool[t].length === 0);
    throw new Error(`The Thirtieth Celebration pack isn't ready yet (no ${missing.join("/")} printings in the pool). Your pack was not opened.`);
  }
  const pack: string[] = [];
  for (const slot of CELEBRATION_PACK_SLOTS) {
    let tier: ArtTier = slot[slot.length - 1]!.tier;
    if (slot.length > 1) {
      let roll = rng();
      for (const entry of slot) {
        if (roll < entry.rate) { tier = entry.tier; break; }
        roll -= entry.rate;
      }
    }
    const ids = pool[tier];
    pack.push(ids[Math.floor(rng() * ids.length)]!);
  }
  return pack;
}

// ---- Exclusion: artTier cards come ONLY from Thirtieth Celebration ----
// Regular pool built from the live card list with an explicit
// artTier filter, so new evolution bases (no artTier) join the
// regular pool normally while celebration printings never can —
// whatever rarity a celebration printing carries.
export function buildRegularPackPool(cards: readonly CelebrationCardLike[]): Record<string, string[]> {
  const regular = cards.filter((c) => !isCelebrationCard(c));
  const by = (rarity: string) => regular.filter((c) => c.rarity === rarity).map((c) => c.id);
  return {
    Common: regular.filter((c) => c.rarity === "Common" && c.sub !== "Basic Reagent").map((c) => c.id),
    Uncommon: by("Uncommon"),
    Rare: by("Rare"),
    Ultra: by("Ultra Rare"),
    Gold: by("Gilded Hyper Rare"),
    Reagent: regular.filter((c) => c.sub === "Basic Reagent").map((c) => c.id),
  };
}
export function rollRegularPackFromCards(cards: readonly CelebrationCardLike[], rng: () => number = Math.random): string[] {
  return rollFromPool(buildRegularPackPool(cards), rng);
}
// Strip any artTier ids out of a curated pool (Stillfist/Emberloft
// snapshots) before rolling — explicit filter, belt and braces.
export function withoutAscendedCards(
  pool: Record<string, string[]>,
  cards: readonly CelebrationCardLike[],
): Record<string, string[]> {
  const ascended = new Set(cards.filter(isCelebrationCard).map((c) => c.id));
  if (ascended.size === 0) return pool;
  const out: Record<string, string[]> = {};
  for (const [k, ids] of Object.entries(pool)) out[k] = ids.filter((id) => !ascended.has(id));
  return out;
}
export function rollCityPackFromCards(
  pool: Record<string, string[]>,
  cards: readonly CelebrationCardLike[],
  rng: () => number = Math.random,
): string[] {
  return rollFromPool(withoutAscendedCards(pool, cards), rng);
}
