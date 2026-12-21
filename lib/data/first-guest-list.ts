export interface SeedInvitedGuest {
  fullName: string;
  invitationType: "single" | "couple";
  maxSeats: number;
  tableName: string;
}

export const FIRST_GUEST_LIST: SeedInvitedGuest[] = [
  // LILAS (5 couples = 10 seats)
  { fullName: "M&Mme NSANGOU", invitationType: "couple", maxSeats: 2, tableName: "LILAS" },
  { fullName: "M&Mme TCHAKOUNTIO", invitationType: "couple", maxSeats: 2, tableName: "LILAS" },
  { fullName: "M&Mme TOYUM", invitationType: "couple", maxSeats: 2, tableName: "LILAS" },
  { fullName: "M&Mme HEUTCHOU", invitationType: "couple", maxSeats: 2, tableName: "LILAS" },
  { fullName: "M&Mme SINTE", invitationType: "couple", maxSeats: 2, tableName: "LILAS" },

  // ROSE POUDRE (5 couples = 10 seats)
  { fullName: "M&Mme KAMARA DIVINE", invitationType: "couple", maxSeats: 2, tableName: "ROSE POUDRE" },
  { fullName: "M&Mme YMGA DJAMEN", invitationType: "couple", maxSeats: 2, tableName: "ROSE POUDRE" },
  { fullName: "M&Mme TAMIBE", invitationType: "couple", maxSeats: 2, tableName: "ROSE POUDRE" },
  { fullName: "M&Mme TALLA BLAISE PASCAL", invitationType: "couple", maxSeats: 2, tableName: "ROSE POUDRE" },
  { fullName: "M&Mme GATCHOU EVARISTE", invitationType: "couple", maxSeats: 2, tableName: "ROSE POUDRE" },

  // HORTENSIA (5 couples = 10 seats)
  { fullName: "M&Mme FAUKA FELIX", invitationType: "couple", maxSeats: 2, tableName: "HORTENSIA" },
  { fullName: "M&Mme ZE AWOUMOU", invitationType: "couple", maxSeats: 2, tableName: "HORTENSIA" },
  { fullName: "M&Mme HAHO ETIENNE", invitationType: "couple", maxSeats: 2, tableName: "HORTENSIA" },
  { fullName: "M&Mme NDJIKE", invitationType: "couple", maxSeats: 2, tableName: "HORTENSIA" },
  { fullName: "M&Mme EBONGUE", invitationType: "couple", maxSeats: 2, tableName: "HORTENSIA" },

  // ALLIUM (5 couples = 10 seats)
  { fullName: "M&Mme MBANG HEU", invitationType: "couple", maxSeats: 2, tableName: "ALLIUM" },
  { fullName: "M&Mme LEBIKA ZACHARIE", invitationType: "couple", maxSeats: 2, tableName: "ALLIUM" },
  { fullName: "M&Mme NYATCHOULEU BAIVOTH", invitationType: "couple", maxSeats: 2, tableName: "ALLIUM" },
  { fullName: "M&Mme MBIANDA SAMUEL", invitationType: "couple", maxSeats: 2, tableName: "ALLIUM" },
  { fullName: "M&Mme DJEUTCHOU ANNE", invitationType: "couple", maxSeats: 2, tableName: "ALLIUM" },

  // PIVOINE (3 couples + 4 singles = 10 seats)
  { fullName: "M&Mme GUEPDJOB", invitationType: "couple", maxSeats: 2, tableName: "PIVOINE" },
  { fullName: "M&Mme GONKEU PENKO", invitationType: "couple", maxSeats: 2, tableName: "PIVOINE" },
  { fullName: "M&Mme MBAH DEFFO", invitationType: "couple", maxSeats: 2, tableName: "PIVOINE" },
  { fullName: "Mme YEPDJOU", invitationType: "single", maxSeats: 1, tableName: "PIVOINE" },
  { fullName: "Mme MIMCHE", invitationType: "single", maxSeats: 1, tableName: "PIVOINE" },
  { fullName: "Mme MOYO FOMO", invitationType: "single", maxSeats: 1, tableName: "PIVOINE" },
  { fullName: "TCHOUNGKEU FRANCOIS", invitationType: "single", maxSeats: 1, tableName: "PIVOINE" },

  // CAMPANULE (5 couples = 10 seats)
  { fullName: "M&Mme MEKOUABOUTH", invitationType: "couple", maxSeats: 2, tableName: "CAMPANULE" },
  { fullName: "M&Mme ELOUNDOU", invitationType: "couple", maxSeats: 2, tableName: "CAMPANULE" },
  { fullName: "M&Mme TANJUFUA", invitationType: "couple", maxSeats: 2, tableName: "CAMPANULE" },
  { fullName: "M&Mme MVONDO", invitationType: "couple", maxSeats: 2, tableName: "CAMPANULE" },
  { fullName: "M&Mme KENFACK", invitationType: "couple", maxSeats: 2, tableName: "CAMPANULE" },

  // OLIVIER (4 couples + 2 singles = 10 seats)
  { fullName: "M&Mme GUEZA SAMUEL", invitationType: "couple", maxSeats: 2, tableName: "OLIVIER" },
  { fullName: "M&Mme WAKPI", invitationType: "couple", maxSeats: 2, tableName: "OLIVIER" },
  { fullName: "M&Mme TAMIYAH", invitationType: "couple", maxSeats: 2, tableName: "OLIVIER" },
  { fullName: "M&Mme KOUNGKEU JEAN CLAUDE", invitationType: "couple", maxSeats: 2, tableName: "OLIVIER" },
  { fullName: "Mme WAFO JEANETTE", invitationType: "single", maxSeats: 1, tableName: "OLIVIER" },
  { fullName: "Mme MANGA REINE", invitationType: "single", maxSeats: 1, tableName: "OLIVIER" },

  // VERVEINE (3 couples + 4 singles = 10 seats)
  { fullName: "M&Mme BUNDA PIERRE", invitationType: "couple", maxSeats: 2, tableName: "VERVEINE" },
  { fullName: "M&Mme KEMADZU FRANKLIN", invitationType: "couple", maxSeats: 2, tableName: "VERVEINE" },
  { fullName: "M&Mme TCHOUTA JUNIOR", invitationType: "couple", maxSeats: 2, tableName: "VERVEINE" },
  { fullName: "M. YONKWA CHRISTIAN", invitationType: "single", maxSeats: 1, tableName: "VERVEINE" },
  { fullName: "M. TCHOUTA (MANDELA)", invitationType: "single", maxSeats: 1, tableName: "VERVEINE" },
  { fullName: "TCHOUTA MIREILLE", invitationType: "single", maxSeats: 1, tableName: "VERVEINE" },
  { fullName: "TOUKAM TCHOUTA ELODIE", invitationType: "single", maxSeats: 1, tableName: "VERVEINE" },

  // CLEMATITE (4 couples + 2 singles = 10 seats)
  { fullName: "M&Mme MBEUSSI JEAN PAUL", invitationType: "couple", maxSeats: 2, tableName: "CLEMATITE" },
  { fullName: "M&Mme BAPOU GISCARD", invitationType: "couple", maxSeats: 2, tableName: "CLEMATITE" },
  { fullName: "M&Mme TCHOUTA WILLIAM", invitationType: "couple", maxSeats: 2, tableName: "CLEMATITE" },
  { fullName: "M&Mme TCHOUTA DIARSIL", invitationType: "couple", maxSeats: 2, tableName: "CLEMATITE" },
  { fullName: "Mme TOUKAM MARTHE Marguerite", invitationType: "single", maxSeats: 1, tableName: "CLEMATITE" },
  { fullName: "M. TCHOUMI SERGES DAVID", invitationType: "single", maxSeats: 1, tableName: "CLEMATITE" },

  // SAUGE FLEURI (4 couples + 2 singles = 10 seats)
  { fullName: "M&Mme HEUGOUP BASILE", invitationType: "couple", maxSeats: 2, tableName: "SAUGE FLEURI" },
  { fullName: "M&Mme NYAMBI OLIVIER", invitationType: "couple", maxSeats: 2, tableName: "SAUGE FLEURI" },
  { fullName: "M&Mme LEBIKA NKOUAYA", invitationType: "couple", maxSeats: 2, tableName: "SAUGE FLEURI" },
  { fullName: "M&Mme MBEUBO ALAIN", invitationType: "couple", maxSeats: 2, tableName: "SAUGE FLEURI" },
  { fullName: "Mme TOUKAM GUILAINE", invitationType: "single", maxSeats: 1, tableName: "SAUGE FLEURI" },
  { fullName: "Mme KOUNGKEU Béatrice", invitationType: "single", maxSeats: 1, tableName: "SAUGE FLEURI" },

  // ROMARIN (4 couples + 2 singles = 10 seats)
  { fullName: "M&Mme DJANTANG", invitationType: "couple", maxSeats: 2, tableName: "ROMARIN" },
  { fullName: "M&Mme TIDO", invitationType: "couple", maxSeats: 2, tableName: "ROMARIN" },
  { fullName: "M&Mme NGASSA", invitationType: "couple", maxSeats: 2, tableName: "ROMARIN" },
  { fullName: "M&Mme YANU", invitationType: "couple", maxSeats: 2, tableName: "ROMARIN" },
  { fullName: "Mme KAGHO MARIE ROSE", invitationType: "single", maxSeats: 1, tableName: "ROMARIN" },
  { fullName: "Mme TAFOFOU MYRIAM", invitationType: "single", maxSeats: 1, tableName: "ROMARIN" },

  // PARME (4 couples + 2 singles = 10 seats)
  { fullName: "M&Mme DJANDJEU", invitationType: "couple", maxSeats: 2, tableName: "PARME" },
  { fullName: "M&Mme TALLA", invitationType: "couple", maxSeats: 2, tableName: "PARME" },
  { fullName: "M&Mme YEPMO", invitationType: "couple", maxSeats: 2, tableName: "PARME" },
  { fullName: "M&Mme SANDAGANT", invitationType: "couple", maxSeats: 2, tableName: "PARME" },
  { fullName: "Mme NYAMI LYSETTE", invitationType: "single", maxSeats: 1, tableName: "PARME" },
  { fullName: "Mme TCHOUHOM", invitationType: "single", maxSeats: 1, tableName: "PARME" },

  // MUSCARI (4 couples + 2 singles = 10 seats)
  { fullName: "M&Mme RAMAHANG", invitationType: "couple", maxSeats: 2, tableName: "MUSCARI" },
  { fullName: "M&Mme GUEFACK", invitationType: "couple", maxSeats: 2, tableName: "MUSCARI" },
  { fullName: "M&Mme SABOU", invitationType: "couple", maxSeats: 2, tableName: "MUSCARI" },
  { fullName: "M&Mme NTCHAKOT", invitationType: "couple", maxSeats: 2, tableName: "MUSCARI" },
  { fullName: "Mme GUEBOT MARIONETTE", invitationType: "single", maxSeats: 1, tableName: "MUSCARI" },
  { fullName: "Mme KEUNDO IRENE", invitationType: "single", maxSeats: 1, tableName: "MUSCARI" },

  // GLICINE (5 couples = 10 seats)
  { fullName: "M&Mme TCHOUBA BAMOU", invitationType: "couple", maxSeats: 2, tableName: "GLICINE" },
  { fullName: "M&Mme MPELIMPA", invitationType: "couple", maxSeats: 2, tableName: "GLICINE" },
  { fullName: "M&Mme YAKAM", invitationType: "couple", maxSeats: 2, tableName: "GLICINE" },
  { fullName: "M&Mme TATKEU", invitationType: "couple", maxSeats: 2, tableName: "GLICINE" },
  { fullName: "M&Mme BAYO", invitationType: "couple", maxSeats: 2, tableName: "GLICINE" },

  // IRIS (5 couples = 10 seats)
  { fullName: "M&Mme FOTSO", invitationType: "couple", maxSeats: 2, tableName: "IRIS" },
  { fullName: "M&Mme LIENOU", invitationType: "couple", maxSeats: 2, tableName: "IRIS" },
  { fullName: "M&Mme TONDJI NANA", invitationType: "couple", maxSeats: 2, tableName: "IRIS" },
  { fullName: "M&Mme TAMBE", invitationType: "couple", maxSeats: 2, tableName: "IRIS" },
  { fullName: "M&Mme TCHAKOUNTE", invitationType: "couple", maxSeats: 2, tableName: "IRIS" },

  // VIOLETTE (5 couples = 10 seats)
  { fullName: "M&Mme FOUMDJI", invitationType: "couple", maxSeats: 2, tableName: "VIOLETTE" },
  { fullName: "M&Mme DEFFO", invitationType: "couple", maxSeats: 2, tableName: "VIOLETTE" },
  { fullName: "M&Mme TENKOU", invitationType: "couple", maxSeats: 2, tableName: "VIOLETTE" },
  { fullName: "M&Mme EKOMI", invitationType: "couple", maxSeats: 2, tableName: "VIOLETTE" },
  { fullName: "M&Mme FOPIN", invitationType: "couple", maxSeats: 2, tableName: "VIOLETTE" },

  // LILAS ROSE (5 couples = 10 seats)
  { fullName: "M&Mme NGASSAM PATRICE", invitationType: "couple", maxSeats: 2, tableName: "LILAS ROSE" },
  { fullName: "M&Mme DONGMOU", invitationType: "couple", maxSeats: 2, tableName: "LILAS ROSE" },
  { fullName: "M&Mme DAMOU", invitationType: "couple", maxSeats: 2, tableName: "LILAS ROSE" },
  { fullName: "M&Mme KOUEBA", invitationType: "couple", maxSeats: 2, tableName: "LILAS ROSE" },
  { fullName: "M&Mme SANDJO", invitationType: "couple", maxSeats: 2, tableName: "LILAS ROSE" },
];
