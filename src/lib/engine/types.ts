/**
 * Types métier centraux du moteur QualiMut
 * (Qualité de Données, Audit des Habilitations & Résilience DORA).
 */

export type StatutRh = 'Actif' | 'Sorti' | 'Retraité';
export type TypeBeneficiaire = 'OuvrantDroit' | 'AyantDroit';
export type StatutMutuelle = 'Actif' | 'Radié' | 'Suspendu';
export type OuiNon = 'Oui' | 'Non';
export type StatutAcces = 'Actif' | 'Révoqué' | 'En attente révocation';
export type GraviteAnomalie = 'Critique' | 'Majeure' | 'Mineure';

export interface RhEffectifRow {
	matricule: string;
	nom: string;
	prenom: string;
	statut_rh: StatutRh;
	date_entree: string;
	date_sortie: string;
	entite: string;
}

export interface MutuelleAdherentRow {
	id_adherent: string;
	matricule: string;
	nir_masque: string;
	type_beneficiaire: TypeBeneficiaire;
	id_ouvrant_droit: string;
	statut_mutuelle: StatutMutuelle;
	date_adhesion: string;
	formule: string;
}

export interface PrestationSanteRow {
	id_prestation: string;
	id_adherent: string;
	date_soins: string;
	acte: string;
	frais_reel: number;
	remboursement_secu: number;
	remboursement_mutuelle: number;
}

export interface HabilitationRow {
	matricule: string;
	outil: string;
	role: string;
	acces_donnees_sante: OuiNon;
	date_attribution: string;
	derniere_revue: string;
	statut_acces: StatutAcces;
}

export interface IncidentDoraRow {
	id_incident: string;
	date_debut: string;
	duree_minutes: number;
	service_impacte: string;
	prestataire_tic: string;
	adherents_impactes: number;
	perte_donnees: OuiNon;
	statut: string;
}

export interface QualiMutDataset {
	rhEffectifs: RhEffectifRow[];
	mutuelleAdherents: MutuelleAdherentRow[];
	prestationsSante: PrestationSanteRow[];
	habilitations: HabilitationRow[];
	incidentsDora: IncidentDoraRow[];
}
