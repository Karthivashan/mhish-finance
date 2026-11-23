import { useTheme } from '../../context/ThemeContext';

const PALETTES = {
  dark: { income: '#34D37B', expense: '#FF7A6E', savings: '#F5C542', grid: 'rgba(247,244,237,0.09)', axis: '#A0C0B1', cursor: 'rgba(247,244,237,0.06)', ring: '#0F4A38' },
  light: { income: '#008C44', expense: '#CD3E32', savings: '#B07600', grid: 'rgba(11,61,46,0.1)', axis: '#5C756A', cursor: 'rgba(11,61,46,0.05)', ring: '#FFFFFC' },
  pro: { income: '#52D387', expense: '#FF6F68', savings: '#FFC455', grid: 'rgba(255,155,84,0.12)', axis: '#E78252', cursor: 'rgba(255,155,84,0.08)', ring: '#4F000B' },
};
export const useChartColors = () => PALETTES[useTheme().theme];
