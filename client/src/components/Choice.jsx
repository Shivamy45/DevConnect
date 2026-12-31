import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";

export default function Choice({
	label,
	options,
	name,
	value,
	defaultValue,
	onChange,
	compact = false,
	icon,
}) {
	return (
		<div className={compact ? "choice compact" : "choice"}>
			{!compact && <span>{label}</span>}
			<Select.Root
				name={name}
				value={value}
				defaultValue={defaultValue}
				onValueChange={onChange}
			>
				<Select.Trigger className="picker" aria-label={label}>
					{icon}
					<Select.Value placeholder="Choose…" />
					<Select.Icon asChild>
						<ChevronDown />
					</Select.Icon>
				</Select.Trigger>
				<Select.Portal>
					<Select.Content
						className="choices"
						position="popper"
						sideOffset={6}
						collisionPadding={12}
						align={compact ? "end" : "start"}
					>
						<Select.Viewport>
							{options.map(([id, text]) => (
								<Select.Item key={id} value={id} className="choice-item">
									<Select.ItemText>{text}</Select.ItemText>
									<Select.ItemIndicator>
										<Check />
									</Select.ItemIndicator>
								</Select.Item>
							))}
						</Select.Viewport>
					</Select.Content>
				</Select.Portal>
			</Select.Root>
		</div>
	);
}
