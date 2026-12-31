import { createHash, createPrivateKey, createPublicKey, type KeyObject } from 'node:crypto';

/** Mit welchem Schlüssel das Addon unterschrieben sein muss. */

/** Der öffentliche Teil unseres Schlüssels. Den geheimen Teil bewahrt das Team auf, er liegt nie im Repo und nie auf dem Server. Bis er erzeugt ist, nimmt der fertige Launcher kein Addon an. */
export const ECHT = 'MCowBQYDK2VwAyEApwvoV6sDISz5RdRzFENwEHR8fSOakiJQVZ0Q4TNTBpw=';

/** Für die Vorschau. Diesen Schlüssel kennt jeder, der fertige Launcher nimmt ihn deshalb nicht an. */
export const vorschauGeheim = (): KeyObject =>
  createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), createHash('sha256').update('FUSSVOLK Vorschau').digest()]), format: 'der', type: 'pkcs8' });
export const vorschauOeffentlich = (): string => createPublicKey(vorschauGeheim()).export({ type: 'spki', format: 'der' }).toString('base64');
